// What the API and the online matches keep in the database, through the TypeORM entities and their repositories.
// Fairies, maps and modes come and go as the game's codes ('pip', 'forest', 'cpu'); the tables hold their catalog
// ids (fairy_id, map_id, mode_id), which the catalog turns them into and back. Soft-deleted rows (deleted_at set)
// are left out of everything: the repositories and query builders do that themselves.
import { randomBytes } from 'node:crypto';
import { In, MoreThan } from 'typeorm';
import type { DataSource, Repository, SelectQueryBuilder } from 'typeorm';
import { messagesOf } from './Messages';
import type { CatalogController } from '@server/controller/CatalogController';
import { Character, GameMap } from '@server/database/entities/Catalog';
import { ChatRow } from '@server/database/entities/Chat';
import { fromJson } from '@server/database/entities/Columns';
import { EndlessRun } from '@server/database/entities/EndlessRun';
import { FriendRow } from '@server/database/entities/Friend';
import { GuildMemberRow, GuildRow, GuildSkillRow } from '@server/database/entities/Guild';
import { MatchRow } from '@server/database/entities/Match';
import { Player } from '@server/database/entities/Player';
import { ProgressRow } from '@server/database/entities/Progress';
import { ReplayRow } from '@server/database/entities/Replay';
import { SettingsRow } from '@server/database/entities/Settings';
import type {
    ChannelRef,
    EndlessInput,
    MatchInput,
    PlayerRef,
    RankRaw,
    ReplayInput,
    SavedDoc,
    SharedReplay,
} from '@server/interfaces';
import { GUILD_XP } from '@/data/guilds';
import { CRESTS, boosted, skillEffect, skillLevels } from '@/data/guild-skills';
import type {
    ChatMessage,
    PlayerLook,
    EndlessRank,
    GuildSkillCode,
    HistoryEntry,
    LeaderEntry,
    MeResponse,
    Progress,
    RankEntry,
    RankingResponse,
    ReplaySummary,
} from '@/types';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** A short random code to share a replay by. */
export function replayCode(): string {
    const b = randomBytes(10);
    let s = '';
    for (let i = 0; i < 10; i++) s += CODE_CHARS[b[i] % CODE_CHARS.length];
    return s;
}

/** Whether an error is a duplicate key on the index called `index`. */
function duplicateOn(e: unknown, index: string): boolean {
    const err = e as { code?: string; message?: string; driverError?: { code?: string } };
    const code = err.code ?? err.driverError?.code;
    return code === 'ER_DUP_ENTRY' && (err.message ?? '').includes(index);
}

/** A date column as ISO text. */
const iso = (d: Date | string) => new Date(d).toISOString();

/** The players, their saves, their history and their replays, kept in MariaDB. */
export class Store {
    readonly kind = 'mariadb';
    private players: Repository<Player>;
    private progress: Repository<ProgressRow>;
    private settings: Repository<SettingsRow>;
    private matches: Repository<MatchRow>;
    private runs: Repository<EndlessRun>;
    private replays: Repository<ReplayRow>;
    private chats: Repository<ChatRow>;

    constructor(
        private db: DataSource,
        private catalog: CatalogController,
    ) {
        this.players = db.getRepository(Player);
        this.progress = db.getRepository(ProgressRow);
        this.settings = db.getRepository(SettingsRow);
        this.matches = db.getRepository(MatchRow);
        this.runs = db.getRepository(EndlessRun);
        this.replays = db.getRepository(ReplayRow);
        this.chats = db.getRepository(ChatRow);
    }

    /** A new guest. */
    async createPlayer(tokenHash: string, name: string): Promise<PlayerRef> {
        const r = await this.players.insert({ tokenHash, name });
        return { id: Number((r.identifiers[0] as { id: number }).id), name };
    }

    /** The player a token's hash belongs to (and note they were seen), or null. */
    async playerByToken(tokenHash: string): Promise<PlayerRef | null> {
        const p = await this.players.findOne({ where: { tokenHash } });
        if (!p) return null;
        await this.players.update({ id: p.id }, { seenAt: new Date() });
        return { id: p.id, name: p.name };
    }

    /** Note that a player was just here (they've closed the game: friends see how long ago). */
    async touch(id: number): Promise<void> {
        await this.players.update({ id }, { seenAt: new Date() });
    }

    /** All a game needs on logging in: the player, their progress and settings, Endless rank and look. */
    async about(p: PlayerRef): Promise<MeResponse> {
        const [progress, settings, endless, look] = await Promise.all([
            this.getProgress(p.id),
            this.getSettings(p.id),
            this.endlessRank(p.id),
            this.lookOf(p.id),
        ]);
        // Settings are kept as the game sent them (checked when saved).
        return { ...p, progress, settings: settings as MeResponse['settings'], endless, look };
    }

    /** What a player wears in chat. */
    async lookOf(id: number): Promise<PlayerLook> {
        const p = await this.players.findOne({ where: { id } });
        return { avatar: p?.avatar ?? 'pip', frame: p?.avatarFrame ?? 'gold', bubble: p?.chatBubble ?? 'night' };
    }

    /** Change what a player wears in chat. */
    async setLook(id: number, look: PlayerLook): Promise<void> {
        await this.players.update({ id }, { avatar: look.avatar, avatarFrame: look.frame, chatBubble: look.bubble });
    }

    /** Give a player a new name. */
    async rename(id: number, name: string): Promise<void> {
        await this.players.update({ id }, { name });
    }

    /** A player's progress, or null if they have none yet. */
    async getProgress(id: number): Promise<SavedDoc<Progress> | null> {
        const r = await this.progress.findOne({ where: { playerId: id } });
        return r ? { data: r.data, savedAt: r.savedAt } : null;
    }

    /** Replace a player's progress (the server's own decision). A soft-deleted row comes back to life. */
    async setProgress(id: number, data: Progress): Promise<void> {
        await this.progress.upsert(
            {
                playerId: id,
                data,
                trophies: data.trophies,
                bestTrophies: data.bestTrophies,
                wins: data.wins,
                endlessBest: data.endlessBest,
                savedAt: Date.now(),
                deletedAt: null,
            },
            ['playerId'],
        );
    }

    /** Whether the player already has the replay recorded at `recorded` (deleted ones too: it was counted). */
    async hasReplay(id: number, recorded: number): Promise<boolean> {
        return (await this.replays.count({ where: { playerId: id, recorded }, withDeleted: true })) > 0;
    }

    /** A player's settings, or null. */
    async getSettings(id: number): Promise<SavedDoc<unknown> | null> {
        const r = await this.settings.findOne({ where: { playerId: id } });
        return r ? { data: r.data, savedAt: r.savedAt } : null;
    }

    /** Keep the newer of the stored settings and these; answers with whichever is kept. */
    async putSettings(id: number, data: unknown, savedAt: number): Promise<SavedDoc<unknown>> {
        const old = await this.settings.findOne({ where: { playerId: id }, withDeleted: true });
        if (old && !old.deletedAt && old.savedAt > savedAt) return { data: old.data, savedAt: old.savedAt };
        await this.settings.upsert({ playerId: id, data: data as object, savedAt, deletedAt: null }, ['playerId']);
        return { data, savedAt };
    }

    /** Add a finished match to the player's history. */
    async addMatch(id: number, m: MatchInput): Promise<void> {
        const c = this.catalog;
        await this.matches.insert({
            playerId: id,
            modeId: c.modeId(m.mode),
            mapId: c.mapId(m.map),
            fairyId: c.characterId(m.fairy),
            rivalFairyId: c.characterId(m.rivalFairy),
            roundsWon: m.roundsWon,
            roundsLost: m.roundsLost,
            won: m.won,
            bestChain: m.bestChain,
            trophyDelta: m.trophyDelta,
            seconds: m.seconds,
            replayId: m.replayId ?? null,
        });
        const xp = m.won ? GUILD_XP.win + GUILD_XP.perTrophy * Math.max(0, m.trophyDelta) : GUILD_XP.loss;
        await this.creditGuild(id, xp, m.won ? CRESTS.win : CRESTS.loss);
    }

    /**
     * Add `xp` to the guild player `id` is in (if any) and to what they've brought it, and `crests` to the player:
     * more of each with the guild's Shared Glory and Crest Hoard. A player in no guild earns neither.
     */
    async creditGuild(id: number, xp: number, crests: number): Promise<void> {
        const member = await this.db.getRepository(GuildMemberRow).findOneBy({ playerId: id });
        if (!member || !(await this.db.getRepository(GuildRow).existsBy({ id: member.guildId }))) return;
        const gid = member.guildId;
        const started = await this.db.getRepository(GuildSkillRow).findBy({ guildId: gid });
        const levels = skillLevels(
            started.map(s => ({ code: this.catalog.skillCode(s.skillId) as GuildSkillCode, level: s.level, exp: 0 })),
        );
        const defs = this.catalog.skillDefs();
        const gain = boosted(xp, skillEffect(defs, levels, 'glory')),
            earned = boosted(crests, skillEffect(defs, levels, 'hoard'));
        if (gain > 0) {
            await this.db.getRepository(GuildRow).increment({ id: gid }, 'xp', gain);
            await this.db.getRepository(GuildMemberRow).increment({ id: member.id }, 'contributed', gain);
        }
        if (earned > 0) await this.players.increment({ id }, 'crests', earned);
    }

    /** The player's latest matches, newest first. */
    async recentMatches(id: number, limit: number) {
        const rows = await this.matches.find({ where: { playerId: id }, order: { id: 'DESC' }, take: limit });
        const c = this.catalog;
        return rows.map(x => ({
            mode: c.modeCode(x.modeId),
            map: c.mapCode(x.mapId),
            fairy: c.characterCode(x.fairyId),
            rivalFairy: c.characterCode(x.rivalFairyId),
            roundsWon: x.roundsWon,
            roundsLost: x.roundsLost,
            won: !!x.won,
            bestChain: x.bestChain,
            trophyDelta: x.trophyDelta,
            seconds: x.seconds,
            at: iso(x.createdAt),
        }));
    }

    /** The player's match history, newest first: matches and Endless runs together, each with its replay's code. */
    async history(id: number, limit: number): Promise<HistoryEntry[]> {
        const order = { createdAt: 'DESC' as const, id: 'DESC' as const };
        const [matches, runs] = await Promise.all([
            this.matches.find({ where: { playerId: id }, order, take: limit }),
            this.runs.find({ where: { playerId: id }, order, take: limit }),
        ]);
        const ids = [...matches, ...runs].map(x => x.replayId).filter((x): x is string => x != null);
        const kept = ids.length
            ? await this.replays.find({ select: { id: true, code: true, recorded: true }, where: { id: In(ids) } })
            : [];
        const replay = new Map(kept.map(r => [String(r.id), r]));
        const c = this.catalog;
        /** The replay's code and when it was recorded, if it's still kept. */
        const of = (rid: string | null) => {
            const r = rid == null ? undefined : replay.get(String(rid));
            return { replay: r?.code ?? null, recorded: r?.recorded == null ? null : Number(r.recorded) };
        };
        const all: (HistoryEntry & { time: number })[] = [
            ...matches.map(x => ({
                mode: c.modeCode(x.modeId),
                map: c.mapCode(x.mapId),
                fairy: c.characterCode(x.fairyId),
                rivalFairy: c.characterCode(x.rivalFairyId) || null,
                roundsWon: x.roundsWon,
                roundsLost: x.roundsLost,
                won: !!x.won,
                bestChain: x.bestChain,
                trophyDelta: x.trophyDelta,
                seconds: x.seconds,
                guardians: 0,
                at: iso(x.createdAt),
                time: new Date(x.createdAt).getTime(),
                ...of(x.replayId),
            })),
            ...runs.map(x => ({
                mode: 'endless',
                map: c.mapCode(x.mapId),
                fairy: c.characterCode(x.fairyId),
                rivalFairy: null,
                roundsWon: 0,
                roundsLost: 0,
                won: false,
                bestChain: x.bestChain,
                trophyDelta: 0,
                seconds: x.seconds,
                guardians: x.guardians,
                at: iso(x.createdAt),
                time: new Date(x.createdAt).getTime(),
                ...of(x.replayId),
            })),
        ];
        all.sort((a, b) => b.time - a.time);
        return all.slice(0, limit).map(({ time: _time, ...entry }) => entry);
    }

    /** Add an Endless run; answers with where the player's best now ranks. */
    async addEndless(id: number, r: EndlessInput): Promise<EndlessRank | null> {
        await this.runs.insert({
            playerId: id,
            seconds: r.seconds,
            guardians: r.guardians,
            fairyId: this.catalog.characterId(r.fairy),
            mapId: this.catalog.mapId(r.map),
            bestChain: r.bestChain,
            replayId: r.replayId ?? null,
        });
        const minutes = Math.floor(r.seconds / 60);
        await this.creditGuild(
            id,
            Math.floor((r.seconds / 60) * GUILD_XP.endlessPerMinute),
            Math.min(CRESTS.endlessMax, minutes * CRESTS.endlessPerMinute),
        );
        return this.endlessRank(id);
    }

    /** Where a player's best Endless run ranks among every player's best, or null without one. */
    async endlessRank(id: number): Promise<EndlessRank | null> {
        const mine = await this.runs.maximum('seconds', { playerId: id });
        if (mine == null) return null;
        const best = Number(mine);
        /** Everyone (still a player) with an Endless run, counted once each. */
        const players = () =>
            this.runs
                .createQueryBuilder('r')
                .innerJoin(Player, 'p', 'p.id = r.playerId AND p.deletedAt IS NULL')
                .select('COUNT(DISTINCT r.playerId)', 'n');
        const ahead = await players().where('r.seconds > :best', { best }).getRawOne<{ n: number | string }>();
        const all = await players().getRawOne<{ n: number | string }>();
        return { rank: Number(ahead?.n ?? 0) + 1, players: Number(all?.n ?? 0), best };
    }

    /** The Endless leaderboard: each player's best run, best first. */
    async leaderboard(limit: number): Promise<LeaderEntry[]> {
        const top = await this.runs
            .createQueryBuilder('r')
            .innerJoin(Player, 'p', 'p.id = r.playerId AND p.deletedAt IS NULL')
            .select('r.playerId', 'playerId')
            .addSelect('MAX(r.seconds)', 'best')
            .groupBy('r.playerId')
            .orderBy('best', 'DESC')
            .addOrderBy('r.playerId', 'ASC')
            .limit(limit)
            .getRawMany<{ playerId: number | string; best: number | string }>();
        if (!top.length) return [];
        const ids = top.map(t => Number(t.playerId));
        const [runs, players] = await Promise.all([
            this.runs.find({ where: { playerId: In(ids) }, order: { seconds: 'DESC', id: 'ASC' } }),
            this.players.findBy({ id: In(ids) }),
        ]);
        const names = new Map(players.map(p => [p.id, p.name]));
        const c = this.catalog;
        return ids.flatMap(pid => {
            // Each player's best run: the first of theirs, as they're ordered best first.
            const r = runs.find(x => x.playerId === pid);
            return r
                ? [
                      {
                          playerId: pid,
                          name: names.get(pid) ?? '',
                          seconds: r.seconds,
                          guardians: r.guardians,
                          fairy: c.characterCode(r.fairyId),
                          map: c.mapCode(r.mapId),
                          at: iso(r.createdAt),
                      },
                  ]
                : [];
        });
    }

    /**
     * The trophy ranking: the `limit` players with the most trophies (ties go to whoever joined first), where player
     * `id` stands among everyone with a record, and how many that is; or, with `friends`, the same among the player and
     * their friends alone.
     */
    async ranking(id: number, limit: number, friends = false): Promise<RankingResponse> {
        // The friends' board ranks only the player and those they're friends with.
        const among = friends
            ? [
                  id,
                  ...(
                      await this.db
                          .getRepository(FriendRow)
                          .find({ select: { friendId: true }, where: { playerId: id, status: 'accepted' } })
                  ).map(f => f.friendId),
              ]
            : null;
        /** Everyone ranked: their progress beside them (still players), and only the friends on that board. */
        const ranked = (): SelectQueryBuilder<ProgressRow> => {
            const q = this.progress
                .createQueryBuilder('pp')
                .innerJoin(Player, 'p', 'p.id = pp.playerId AND p.deletedAt IS NULL');
            return among ? q.where('pp.playerId IN (:...among)', { among }) : q;
        };
        /** Its lines as they're read: who, their face and their trophies. */
        const lines = (q: SelectQueryBuilder<ProgressRow>) =>
            q
                .select('pp.playerId', 'playerId')
                .addSelect('p.name', 'name')
                .addSelect('p.avatar', 'avatar')
                .addSelect('pp.trophies', 'trophies');
        /** One row as a line of the ranking at place `rank`. */
        const entry = (x: RankRaw, rank: number): RankEntry => ({
            rank,
            playerId: Number(x.playerId),
            name: x.name,
            avatar: x.avatar ?? 'pip',
            trophies: Number(x.trophies),
        });
        const rows = await lines(ranked())
            .orderBy('pp.trophies', 'DESC')
            .addOrderBy('pp.playerId', 'ASC')
            .limit(limit)
            .getRawMany<RankRaw>();
        const top = rows.map((x, i) => entry(x, i + 1));
        const players = await ranked().getCount();
        let me = top.find(e => e.playerId === id) ?? null;
        if (!me) {
            const mine = await lines(ranked()).andWhere('pp.playerId = :id', { id }).getRawOne<RankRaw>();
            if (mine) {
                const t = Number(mine.trophies);
                const ahead = await ranked()
                    .andWhere('(pp.trophies > :t OR (pp.trophies = :t AND pp.playerId < :id))', { t, id })
                    .getCount();
                me = entry(mine, ahead + 1);
            }
        }
        return { top, me, players };
    }

    /** Keep a replay; answers with its row id and share code. */
    async addReplay(id: number, r: ReplayInput): Promise<{ id: string; code: string }> {
        for (;;) {
            const code = replayCode();
            try {
                const res = await this.replays.insert({
                    code,
                    playerId: id,
                    modeId: this.catalog.modeId(r.mode),
                    mapId: this.catalog.mapId(r.map),
                    version: r.version,
                    seconds: r.seconds,
                    recorded: r.recorded || null,
                    data: r.data as object,
                });
                return { id: String(res.identifiers[0]?.id), code };
            } catch (e) {
                // Another replay drew the same code: draw again.
                if (!duplicateOn(e, 'replays_code')) throw e;
            }
        }
    }

    /** A replay by its share code, with who played it, or null. */
    async getReplay(code: string): Promise<SharedReplay | null> {
        const r = await this.replays.findOneBy({ code });
        if (!r) return null;
        const p = await this.players.findOne({ where: { id: r.playerId }, withDeleted: true });
        return {
            code: r.code,
            mode: this.catalog.modeCode(r.modeId),
            map: this.catalog.mapCode(r.mapId),
            version: r.version,
            seconds: r.seconds,
            name: p?.name ?? '',
            at: iso(r.createdAt),
            data: r.data,
        };
    }

    /** The player's replays, newest first, without their recordings (only who flew and the score, read from them). */
    async listReplays(id: number, limit: number): Promise<ReplaySummary[]> {
        const rows = await this.replays
            .createQueryBuilder('r')
            .select('r.code', 'code')
            .addSelect('r.modeId', 'modeId')
            .addSelect('r.mapId', 'mapId')
            .addSelect('r.seconds', 'seconds')
            .addSelect('r.createdAt', 'createdAt')
            .addSelect('r.recorded', 'recorded')
            .addSelect("JSON_EXTRACT(r.data, '$.fairies')", 'fairies')
            .addSelect("JSON_EXTRACT(r.data, '$.wins')", 'wins')
            .where('r.playerId = :id', { id })
            .orderBy('r.id', 'DESC')
            .limit(limit)
            .getRawMany<{
                code: string;
                modeId: number | string;
                mapId: number | string;
                seconds: number | string;
                createdAt: Date;
                recorded: string | number | null;
                fairies: unknown;
                wins: unknown;
            }>();
        /** A JSON array value, or null. */
        const pair = <T>(v: unknown): [T, T] | null => {
            try {
                const a = fromJson(v);
                return Array.isArray(a) && a.length === 2 ? (a as [T, T]) : null;
            } catch {
                return null;
            }
        };
        return rows.map(x => ({
            code: x.code,
            mode: this.catalog.modeCode(Number(x.modeId)),
            map: this.catalog.mapCode(Number(x.mapId)),
            seconds: Number(x.seconds),
            at: iso(x.createdAt),
            fairies: pair<string>(x.fairies),
            wins: pair<number>(x.wins),
            recorded: x.recorded == null ? null : Number(x.recorded),
        }));
    }

    /** A chat channel's id by its code, if it's open (enabled and not deleted). */
    channelId(code: string): number | null {
        return this.catalog.channelId(code);
    }

    /** Post a message on a channel; answers with it as the API hands it out. */
    async addChat(p: PlayerRef, channel: ChannelRef, body: string): Promise<ChatMessage> {
        const r = await this.chats.insert({ channelId: channel.id, playerId: p.id, body });
        const id = Number(r.identifiers[0]?.id);
        const look = await this.lookOf(p.id);
        return { id, channel: channel.code, playerId: p.id, name: p.name, body, at: new Date().toISOString(), look };
    }

    /** A channel's latest messages (at most `limit`, after id `after`), oldest first, with who wrote them. */
    async chat(channel: ChannelRef, after: number, limit: number): Promise<ChatMessage[]> {
        const rows = await this.chats.find({
            where: { channelId: channel.id, id: MoreThan(String(after)) },
            order: { id: 'DESC' },
            take: limit,
        });
        return messagesOf(this.db, rows, channel.code);
    }

    /** A fairy's spritesheet (PNG bytes) by her code, or null when she has none. */
    async characterSheet(code: string): Promise<Buffer | null> {
        const r = await this.db.getRepository(Character).findOne({
            select: { id: true, spriteSheet: true },
            where: { code },
            withDeleted: true,
        });
        return r?.spriteSheet ?? null;
    }

    /** A map's monster sheet (PNG bytes) by its code, or null when it has none. */
    async monsterSheet(code: string): Promise<Buffer | null> {
        const r = await this.db.getRepository(GameMap).findOne({
            select: { id: true, monsterSheet: true },
            where: { code },
            withDeleted: true,
        });
        return r?.monsterSheet ?? null;
    }

    /** Close the connection. */
    close(): Promise<void> {
        return this.db.destroy();
    }
}
