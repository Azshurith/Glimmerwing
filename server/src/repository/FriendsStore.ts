// Friends in MariaDB: requests, friendships, blocks, gifts and private messages (players_friends, players_gifts,
// and players_messages on the 'direct' channel), through the TypeORM entities. A friendship is a row each way; a
// request or a block is the one row of whoever made it. Soft-deleted rows are left out everywhere and brought back
// by the upserts.
import { In, IsNull, MoreThan } from 'typeorm';
import type { DataSource, Repository } from 'typeorm';
import { messagesOf } from './Messages';
import { statusOf } from '@server/controller/PresenceController';
import { ChatRow } from '@server/database/entities/Chat';
import { FriendRow, GiftRow } from '@server/database/entities/Friend';
import { GuildMemberRow } from '@server/database/entities/Guild';
import { Player } from '@server/database/entities/Player';
import { ProgressRow } from '@server/database/entities/Progress';
import { HttpError } from '@server/helper/HttpError';
import type { FriendStanding } from '@server/interfaces';
import { GIFT_STARDUST, MAX_FRIENDS, playerLevel } from '@/data/levels';
import type {
    ChatMessage,
    FriendAddResponse,
    FriendEntry,
    FriendPerson,
    FriendRequest,
    FriendsResponse,
} from '@/types';

/** A date column as ISO text. */
const iso = (d: Date | string) => new Date(d).toISOString();

/** Today's date (UTC) as MariaDB writes it, for the one-gift-a-day rule. */
const today = () => new Date().toISOString().slice(0, 10);

/** Friends, kept in MariaDB. */
export class FriendsStore {
    private friends: Repository<FriendRow>;
    private gifts: Repository<GiftRow>;
    private players: Repository<Player>;
    private chats: Repository<ChatRow>;

    constructor(private db: DataSource) {
        this.friends = db.getRepository(FriendRow);
        this.gifts = db.getRepository(GiftRow);
        this.players = db.getRepository(Player);
        this.chats = db.getRepository(ChatRow);
    }

    /** The players `ids` (those still playing) as the friends screen shows them, with when each was last seen. */
    private async people(ids: number[]): Promise<Map<number, FriendPerson & { seen: string }>> {
        if (!ids.length) return new Map();
        const [players, progress] = await Promise.all([
            this.players.findBy({ id: In(ids) }),
            this.db.getRepository(ProgressRow).findBy({ playerId: In(ids) }),
        ]);
        const trophies = new Map(progress.map(p => [p.playerId, p]));
        return new Map(
            players.map(p => {
                const t = trophies.get(p.id);
                return [
                    p.id,
                    {
                        id: p.id,
                        name: p.name,
                        avatar: p.avatar,
                        level: playerLevel(t?.bestTrophies ?? 0),
                        trophies: t?.trophies ?? 0,
                        seen: iso(p.seenAt),
                    },
                ];
            }),
        );
    }

    /** How player `a` stands with player `b` (their row toward `b`), or null. */
    private async row(a: number, b: number): Promise<FriendStanding | null> {
        return (await this.friends.findOneBy({ playerId: a, friendId: b }))?.status ?? null;
    }

    /** Set player `a`'s row toward `b` (bringing a deleted one back). */
    private async put(a: number, b: number, status: FriendStanding): Promise<void> {
        await this.friends.upsert({ playerId: a, friendId: b, status, isFavorite: 0, deletedAt: null }, [
            'playerId',
            'friendId',
        ]);
    }

    /** Soft-delete player `a`'s row toward `b`, if it has one of these statuses. */
    private async drop(a: number, b: number, statuses: FriendStanding[]): Promise<void> {
        await this.friends.softDelete({ playerId: a, friendId: b, status: In(statuses), deletedAt: IsNull() });
    }

    /** How many friends a player has. */
    private count(id: number): Promise<number> {
        return this.friends.countBy({ playerId: id, status: 'accepted' });
    }

    /** Who sees where player `id` is: their friends and the rest of their guild. */
    async watchers(id: number): Promise<number[]> {
        const members = this.db.getRepository(GuildMemberRow);
        const [friends, mine] = await Promise.all([
            this.friends.find({ select: { friendId: true }, where: { playerId: id, status: 'accepted' } }),
            members.findOneBy({ playerId: id }),
        ]);
        const guild = mine ? await members.find({ select: { playerId: true }, where: { guildId: mine.guildId } }) : [];
        const ids = new Set([...friends.map(f => f.friendId), ...guild.map(m => m.playerId)]);
        ids.delete(id);
        return [...ids];
    }

    /** Whether two players are friends. */
    async areFriends(a: number, b: number): Promise<boolean> {
        return (await this.row(a, b)) === 'accepted';
    }

    /** Everything the friends screen shows for player `id`. */
    async list(id: number): Promise<FriendsResponse> {
        const [friends, incoming, outgoing, blocked, me] = await Promise.all([
            this.friends.findBy({ playerId: id, status: 'accepted' }),
            this.friends.find({ where: { friendId: id, status: 'pending' }, order: { createdAt: 'DESC' } }),
            this.friends.find({ where: { playerId: id, status: 'pending' }, order: { createdAt: 'DESC' } }),
            this.friends.findBy({ playerId: id, status: 'blocked' }),
            this.players.findOneBy({ id }),
        ]);
        const sent = friends.length
            ? await this.gifts.findBy({ playerId: id, day: today(), toPlayerId: In(friends.map(f => f.friendId)) })
            : [];
        const gifted = new Set(sent.map(g => g.toPlayerId));
        const people = await this.people([
            ...friends.map(f => f.friendId),
            ...incoming.map(f => f.playerId),
            ...outgoing.map(f => f.friendId),
            ...blocked.map(f => f.friendId),
        ]);
        /** The players behind rows (by `key`), those still playing. */
        const who = (rows: FriendRow[], key: 'playerId' | 'friendId') =>
            rows.flatMap(r => {
                const p = people.get(r[key]);
                return p ? [{ row: r, p }] : [];
            });
        /** A person on the friends screen, without when they were last seen. */
        const person = ({ seen: _seen, ...p }: FriendPerson & { seen: string }): FriendPerson => p;
        /** A request as the friends screen lists it. */
        const request = ({ row, p }: { row: FriendRow; p: FriendPerson & { seen: string } }): FriendRequest => ({
            ...person(p),
            at: iso(row.createdAt),
        });
        return {
            code: id,
            friends: who(friends, 'friendId').map(({ row, p }): FriendEntry => ({
                ...person(p),
                status: statusOf(p.id),
                seen: p.seen,
                favorite: !!row.isFavorite,
                giftSent: gifted.has(p.id),
            })),
            incoming: who(incoming, 'playerId').map(request),
            outgoing: who(outgoing, 'friendId').map(request),
            blocked: who(blocked, 'friendId')
                .map(({ p }) => person(p))
                .sort((a, b) => a.name.localeCompare(b.name)),
            max: MAX_FRIENDS,
            stardust: me?.stardust ?? 0,
        };
    }

    /**
     * The player a search names: by friend code (their id, with or without a leading #) or by name (as long as only
     * one player has it).
     */
    async find(query: string): Promise<{ id: number; name: string }> {
        const q = query.trim();
        const code = /^#?(\d{1,9})$/.exec(q);
        const found = await this.players.find({
            select: { id: true, name: true },
            where: code ? { id: Number(code[1]) } : { name: q },
            take: 2,
        });
        if (!found.length) throw new HttpError(404, 'No player by that name or ID');
        if (found.length > 1) throw new HttpError(409, 'Several players have that name: use their ID');
        return { id: found[0].id, name: found[0].name };
    }

    /** Player `id` asks `to` to be friends; if `to` had already asked them, they're friends at once. */
    async request(id: number, to: number, name: string): Promise<FriendAddResponse> {
        if (to === id) throw new HttpError(400, "That's you!");
        const mine = await this.row(id, to),
            theirs = await this.row(to, id);
        if (mine === 'accepted') throw new HttpError(409, `${name} is already your friend`);
        if (mine === 'blocked') throw new HttpError(409, `You blocked ${name}: unblock them first`);
        if (mine === 'pending') throw new HttpError(409, `You already asked ${name}`);
        // Someone who blocked the player never hears from them; say no more than that it can't be sent.
        if (theirs === 'blocked') throw new HttpError(403, "That request can't be sent");
        if (theirs === 'pending') {
            await this.accept(id, to);
            return { result: 'friends', name };
        }
        if ((await this.count(id)) >= MAX_FRIENDS) throw new HttpError(409, 'Your friend list is full');
        await this.put(id, to, 'pending');
        return { result: 'sent', name };
    }

    /** Player `id` accepts the request `from` sent them. */
    async accept(id: number, from: number): Promise<void> {
        if ((await this.row(from, id)) !== 'pending') throw new HttpError(404, 'No such request');
        if ((await this.count(id)) >= MAX_FRIENDS) throw new HttpError(409, 'Your friend list is full');
        if ((await this.count(from)) >= MAX_FRIENDS) throw new HttpError(409, 'Their friend list is full');
        await this.put(from, id, 'accepted');
        await this.put(id, from, 'accepted');
    }

    /** Player `id` turns down the request `from` sent them. */
    async decline(id: number, from: number): Promise<void> {
        await this.drop(from, id, ['pending']);
    }

    /** Player `id` takes back the request they sent `to`. */
    async cancel(id: number, to: number): Promise<void> {
        await this.drop(id, to, ['pending']);
    }

    /** Player `id` and `other` stop being friends. */
    async remove(id: number, other: number): Promise<void> {
        await this.drop(id, other, ['accepted']);
        await this.drop(other, id, ['accepted']);
    }

    /** Player `id` blocks `other`: no longer friends, no requests either way, no messages. */
    async block(id: number, other: number): Promise<void> {
        if (other === id) throw new HttpError(400, "That's you!");
        await this.drop(other, id, ['accepted', 'pending']);
        await this.put(id, other, 'blocked');
    }

    /** Player `id` unblocks `other`. */
    async unblock(id: number, other: number): Promise<void> {
        await this.drop(id, other, ['blocked']);
    }

    /** Player `id` stars (or unstars) their friend `other`, so they're listed first. */
    async favorite(id: number, other: number, on: boolean): Promise<void> {
        await this.friends.update(
            { playerId: id, friendId: other, status: 'accepted', deletedAt: IsNull() },
            { isFavorite: on ? 1 : 0 },
        );
    }

    /** Player `id` sends their friend `to` today's gift: stardust for them, once a day each. */
    async gift(id: number, to: number): Promise<{ stardust: number }> {
        if (!(await this.areFriends(id, to))) throw new HttpError(403, 'You can only send gifts to friends');
        try {
            await this.gifts.insert({ playerId: id, toPlayerId: to, day: today(), stardust: GIFT_STARDUST });
        } catch (e) {
            if ((e as { code?: string }).code === 'ER_DUP_ENTRY')
                throw new HttpError(409, 'You already sent them a gift today');
            throw e;
        }
        await this.players.increment({ id: to }, 'stardust', GIFT_STARDUST);
        return { stardust: GIFT_STARDUST };
    }

    /** The private messages between `id` and `other` (newer than id `after`, at most `limit`), oldest first. */
    async direct(id: number, other: number, channel: number, after: number, limit: number): Promise<ChatMessage[]> {
        const newer = { channelId: channel, id: MoreThan(String(after)) };
        const rows = await this.chats.find({
            where: [
                { ...newer, playerId: id, toPlayerId: other },
                { ...newer, playerId: other, toPlayerId: id },
            ],
            order: { id: 'DESC' },
            take: limit,
        });
        return messagesOf(this.db, rows, 'direct');
    }

    /** Send a private message from `id` to their friend `to` on the direct channel; answers with it. */
    async send(id: number, to: number, channel: number, body: string): Promise<ChatMessage> {
        if (!(await this.areFriends(id, to))) throw new HttpError(403, 'You can only message friends');
        const r = await this.chats.insert({ channelId: channel, playerId: id, toPlayerId: to, body });
        // The new message: by its id, or (should the driver not say) the latest between the two.
        const made = Number(r.identifiers[0]?.id);
        const [msg] = await this.direct(id, to, channel, Number.isFinite(made) ? made - 1 : 0, 1);
        return msg;
    }
}
