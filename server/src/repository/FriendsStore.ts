// Friends in MariaDB: requests, friendships, blocks, gifts and private messages (players_friends, players_gifts,
// and players_messages on the 'direct' channel). A friendship is a row each way; a request or a block is the one
// row of whoever made it. Soft-deleted rows are left out everywhere and brought back by the upserts.
import type { DataSource } from 'typeorm';
import { HttpError } from '@server/helper/HttpError';
import { statusOf } from '@server/controller/PresenceController';
import { GIFT_STARDUST, MAX_FRIENDS, playerLevel } from '@/data/levels';
import type {
    ChatMessage,
    FriendAddResponse,
    FriendEntry,
    FriendPerson,
    FriendRequest,
    FriendsResponse,
} from '@/types';

/** A player as the friends queries give them: id, name, avatar and trophies (now and at best). */
interface PersonSql {
    id: number;
    name: string;
    avatar: string;
    trophies: number | null;
    best: number | null;
}

/** The columns of a player and their trophies, for a query that joins `players p` and `players_progress pp`. */
const PERSON = 'p.id, p.name, p.avatar, pp.trophies, pp.best_trophies AS best';

/** A player's progress beside them (they may not have played yet). */
const PROGRESS = 'LEFT JOIN players_progress pp ON pp.player_id = p.id AND pp.deleted_at IS NULL';

/** A date column as ISO text. */
const iso = (d: Date | string) => new Date(d).toISOString();

/** Today's date (UTC) as MariaDB writes it, for the one-gift-a-day rule. */
const today = () => new Date().toISOString().slice(0, 10);

/** A row as a person on the friends screen. */
function person(x: PersonSql): FriendPerson {
    return {
        id: Number(x.id),
        name: x.name,
        avatar: x.avatar,
        level: playerLevel(Number(x.best ?? 0)),
        trophies: Number(x.trophies ?? 0),
    };
}

/** Friends, kept in MariaDB. */
export class FriendsStore {
    constructor(private db: DataSource) {}

    /** Rows of a raw query. */
    private rows<T>(sql: string, args: unknown[] = []): Promise<T[]> {
        return this.db.query(sql, args) as Promise<T[]>;
    }

    /** How player `a` stands with player `b` (their row toward `b`), or null. */
    private async row(a: number, b: number): Promise<string | null> {
        const [r] = await this.rows<{ status: string }>(
            'SELECT status FROM players_friends WHERE player_id = ? AND friend_id = ? AND deleted_at IS NULL',
            [a, b],
        );
        return r?.status ?? null;
    }

    /** Set player `a`'s row toward `b` (bringing a deleted one back). */
    private async put(a: number, b: number, status: string): Promise<void> {
        await this.rows(
            `INSERT INTO players_friends (player_id, friend_id, status) VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE status = VALUES(status), is_favorite = 0, deleted_at = NULL`,
            [a, b, status],
        );
    }

    /** Soft-delete player `a`'s row toward `b`, if it has one of these statuses. */
    private async drop(a: number, b: number, statuses: string[]): Promise<void> {
        await this.rows(
            `UPDATE players_friends SET deleted_at = NOW() WHERE player_id = ? AND friend_id = ?
             AND status IN (${statuses.map(() => '?').join(', ')}) AND deleted_at IS NULL`,
            [a, b, ...statuses],
        );
    }

    /** How many friends a player has. */
    private async count(id: number): Promise<number> {
        const [r] = await this.rows<{ n: number | string }>(
            `SELECT COUNT(*) AS n FROM players_friends
             WHERE player_id = ? AND status = 'accepted' AND deleted_at IS NULL`,
            [id],
        );
        return Number(r?.n ?? 0);
    }

    /** Who sees where player `id` is: their friends and the rest of their guild. */
    async watchers(id: number): Promise<number[]> {
        const r = await this.rows<{ id: number | string }>(
            `SELECT f.friend_id AS id FROM players_friends f
             WHERE f.player_id = ? AND f.status = 'accepted' AND f.deleted_at IS NULL
             UNION SELECT o.player_id FROM guilds_members m
             JOIN guilds_members o ON o.guild_id = m.guild_id AND o.deleted_at IS NULL AND o.player_id <> m.player_id
             WHERE m.player_id = ? AND m.deleted_at IS NULL`,
            [id, id],
        );
        return r.map(x => Number(x.id));
    }

    /** Whether two players are friends. */
    async areFriends(a: number, b: number): Promise<boolean> {
        return (await this.row(a, b)) === 'accepted';
    }

    /** Everything the friends screen shows for player `id`. */
    async list(id: number): Promise<FriendsResponse> {
        const friends = await this.rows<PersonSql & { favorite: number; seen_at: Date; gift: number | null }>(
            `SELECT ${PERSON}, f.is_favorite AS favorite, p.seen_at, g.id AS gift
             FROM players_friends f JOIN players p ON p.id = f.friend_id AND p.deleted_at IS NULL ${PROGRESS}
             LEFT JOIN players_gifts g ON g.player_id = f.player_id AND g.to_player_id = f.friend_id
                AND g.day = ? AND g.deleted_at IS NULL
             WHERE f.player_id = ? AND f.status = 'accepted' AND f.deleted_at IS NULL`,
            [today(), id],
        );
        /** The requests sent to (`to`) or by the player, newest first. */
        const requests = (to: boolean) =>
            this.rows<PersonSql & { created_at: Date }>(
                `SELECT ${PERSON}, f.created_at FROM players_friends f
                 JOIN players p ON p.id = f.${to ? 'player_id' : 'friend_id'} AND p.deleted_at IS NULL ${PROGRESS}
                 WHERE f.${to ? 'friend_id' : 'player_id'} = ? AND f.status = 'pending' AND f.deleted_at IS NULL
                 ORDER BY f.created_at DESC`,
                [id],
            );
        const [incoming, outgoing] = await Promise.all([requests(true), requests(false)]);
        const blocked = await this.rows<PersonSql>(
            `SELECT ${PERSON} FROM players_friends f JOIN players p ON p.id = f.friend_id AND p.deleted_at IS NULL
             ${PROGRESS} WHERE f.player_id = ? AND f.status = 'blocked' AND f.deleted_at IS NULL ORDER BY p.name`,
            [id],
        );
        const [me] = await this.rows<{ stardust: number }>('SELECT stardust FROM players WHERE id = ?', [id]);
        const request = (x: PersonSql & { created_at: Date }): FriendRequest => ({
            ...person(x),
            at: iso(x.created_at),
        });
        return {
            code: id,
            friends: friends.map((x): FriendEntry => ({
                ...person(x),
                status: statusOf(Number(x.id)),
                seen: iso(x.seen_at),
                favorite: !!Number(x.favorite),
                giftSent: x.gift != null,
            })),
            incoming: incoming.map(request),
            outgoing: outgoing.map(request),
            blocked: blocked.map(person),
            max: MAX_FRIENDS,
            stardust: Number(me?.stardust ?? 0),
        };
    }

    /**
     * The player a search names: by friend code (their id, with or without a leading #) or by name (as long as only
     * one player has it).
     */
    async find(query: string): Promise<{ id: number; name: string }> {
        const q = query.trim();
        const code = /^#?(\d{1,9})$/.exec(q);
        const found = code
            ? await this.rows<{ id: number; name: string }>(
                  'SELECT id, name FROM players WHERE id = ? AND deleted_at IS NULL',
                  [Number(code[1])],
              )
            : await this.rows<{ id: number; name: string }>(
                  'SELECT id, name FROM players WHERE name = ? AND deleted_at IS NULL LIMIT 2',
                  [q],
              );
        if (!found.length) throw new HttpError(404, 'No player by that name or ID');
        if (found.length > 1) throw new HttpError(409, 'Several players have that name: use their ID');
        return { id: Number(found[0].id), name: found[0].name };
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
        await this.rows(
            `UPDATE players_friends SET is_favorite = ? WHERE player_id = ? AND friend_id = ?
             AND status = 'accepted' AND deleted_at IS NULL`,
            [on ? 1 : 0, id, other],
        );
    }

    /** Player `id` sends their friend `to` today's gift: stardust for them, once a day each. */
    async gift(id: number, to: number): Promise<{ stardust: number }> {
        if (!(await this.areFriends(id, to))) throw new HttpError(403, 'You can only send gifts to friends');
        try {
            await this.rows('INSERT INTO players_gifts (player_id, to_player_id, day, stardust) VALUES (?, ?, ?, ?)', [
                id,
                to,
                today(),
                GIFT_STARDUST,
            ]);
        } catch (e) {
            if ((e as { code?: string }).code === 'ER_DUP_ENTRY')
                throw new HttpError(409, 'You already sent them a gift today');
            throw e;
        }
        await this.rows('UPDATE players SET stardust = stardust + ? WHERE id = ?', [GIFT_STARDUST, to]);
        return { stardust: GIFT_STARDUST };
    }

    /** The private messages between `id` and `other` (newer than id `after`, at most `limit`), oldest first. */
    async direct(id: number, other: number, channel: number, after: number, limit: number): Promise<ChatMessage[]> {
        const rows = await this.rows<{
            id: number | string;
            player_id: number;
            name: string;
            avatar: string;
            avatar_frame: string;
            chat_bubble: string;
            body: string;
            created_at: Date;
        }>(
            `SELECT c.id, c.player_id, p.name, p.avatar, p.avatar_frame, p.chat_bubble, c.body, c.created_at
             FROM players_messages c JOIN players p ON p.id = c.player_id AND p.deleted_at IS NULL
             WHERE c.channel_id = ? AND c.id > ? AND c.deleted_at IS NULL
                AND ((c.player_id = ? AND c.to_player_id = ?) OR (c.player_id = ? AND c.to_player_id = ?))
             ORDER BY c.id DESC LIMIT ?`,
            [channel, after, id, other, other, id, limit],
        );
        return rows.reverse().map(x => ({
            id: Number(x.id),
            channel: 'direct',
            playerId: Number(x.player_id),
            name: x.name,
            body: x.body,
            at: iso(x.created_at),
            look: { avatar: x.avatar, frame: x.avatar_frame, bubble: x.chat_bubble },
        }));
    }

    /** Send a private message from `id` to their friend `to` on the direct channel; answers with it. */
    async send(id: number, to: number, channel: number, body: string): Promise<ChatMessage> {
        if (!(await this.areFriends(id, to))) throw new HttpError(403, 'You can only message friends');
        const r = (await this.db.query(
            'INSERT INTO players_messages (channel_id, player_id, to_player_id, body) VALUES (?, ?, ?, ?)',
            [channel, id, to, body],
        )) as { insertId?: number | string };
        // The new message: by its id, or (should the driver not say) the latest between the two.
        const made = Number(r.insertId);
        const [msg] = await this.direct(id, to, channel, Number.isFinite(made) ? made - 1 : 0, 1);
        return msg;
    }
}
