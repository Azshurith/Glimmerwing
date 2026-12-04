// What the API and the online matches keep in the database, through the TypeORM entities. Fairies, maps and modes
// come and go as the game's codes ('pip', 'forest', 'cpu'); the tables hold their catalog ids (fairy_id, map_id,
// mode_id), which the catalog turns them into and back. Soft-deleted rows
// (deleted_at set) are left out of everything: the repositories do that themselves, and the few raw queries
// (rankings and summaries) say so in their WHERE.
import { randomBytes } from 'node:crypto';
import type { DataSource, Repository } from 'typeorm';
import type { Catalog } from '@server/controller/Catalog';
import { fromJson } from '@server/database/entities/Columns';
import { GUILD_XP } from '@/data/guilds';
import { CRESTS, boosted, skillEffect, skillLevels } from '@/data/guild-skills';
import { ChatRow } from '@server/database/entities/Chat';
import { EndlessRun } from '@server/database/entities/EndlessRun';
import { MatchRow } from '@server/database/entities/Match';
import { Player } from '@server/database/entities/Player';
import { ProgressRow } from '@server/database/entities/Progress';
import { ReplayRow } from '@server/database/entities/Replay';
import { SettingsRow } from '@server/database/entities/Settings';
import type {
    ChatMessage,
    PlayerLook,
    EndlessRank,
    GuildSkillCode,
    HistoryEntry,
    LeaderEntry,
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

/** A player as the API hands them out. */
export interface PlayerRef {
    id: number;
    name: string;
}

/** A chat channel as the API hands it out: its code and its types_channels id. */
export interface ChannelRef {
    code: string;
    id: number;
}

/** A saved document and when it was saved (ms). */
export interface SavedDoc<T> {
    data: T;
    savedAt: number;
}

/** A finished match to keep in the history. */
export interface MatchInput {
    mode: string;
    map: string;
    fairy: string;
    rivalFairy: string;
    roundsWon: number;
    roundsLost: number;
    won: boolean;
    bestChain: number;
    trophyDelta: number;
    seconds: number;
    /** The players_replays id of its replay. */
    replayId?: string | null;
}

/** A finished Endless run. */
export interface EndlessInput {
    seconds: number;
    guardians: number;
    fairy: string;
    map: string;
    bestChain: number;
    /** The players_replays id of its replay. */
    replayId?: string | null;
}

/** A replay to keep. */
export interface ReplayInput {
    mode: string;
    map: string;
    version: string;
    seconds: number;
    recorded: number | null;
    data: unknown;
}

/** A shared replay as GET /api/replays/<code> answers. */
export interface SharedReplay {
    code: string;
    mode: string;
    map: string;
    version: string;
    seconds: number;
    name: string;
    at: string;
    data: unknown;
}

/** Whether an error is a duplicate key on the index called `index`. */
function duplicateOn(e: unknown, index: string): boolean {
    const err = e as { code?: string; message?: string; driverError?: { code?: string } };
    const code = err.code ?? err.driverError?.code;
    return code === 'ER_DUP_ENTRY' && String(err.message ?? '').includes(index);
}

/** A date column as ISO text. */
const iso = (d: Date | string) => new Date(d).toISOString();

/** A line of the trophy ranking as the database gives it. */
interface RankRowSql {
    player_id: number;
    name: string;
    avatar: string | null;
    trophies: number;
}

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
        private catalog: Catalog,
    ) {
        this.players = db.getRepository(Player);
        this.progress = db.getRepository(ProgressRow);
        this.settings = db.getRepository(SettingsRow);
        this.matches = db.getRepository(MatchRow);
        this.runs = db.getRepository(EndlessRun);
        this.replays = db.getRepository(ReplayRow);
        this.chats = db.getRepository(ChatRow);
    }

    /** Rows of a raw query. */
    private rows<T>(sql: string, args: unknown[] = []): Promise<T[]> {
        return this.db.query(sql, args) as Promise<T[]>;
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
        const [m] = await this.rows<{ guild_id: number }>(
            `SELECT m.guild_id FROM guilds_members m JOIN guilds g ON g.id = m.guild_id AND g.deleted_at IS NULL
             WHERE m.player_id = ? AND m.deleted_at IS NULL`,
            [id],
        );
        if (!m) return;
        const gid = Number(m.guild_id);
        const levels = skillLevels(
            (
                await this.rows<{ code: GuildSkillCode; level: number }>(
                    `SELECT s.code, g.level FROM guilds_skills g JOIN skills s ON s.id = g.skill_id
                     WHERE g.guild_id = ? AND g.deleted_at IS NULL`,
                    [gid],
                )
            ).map(s => ({ code: s.code, level: Number(s.level), exp: 0 })),
        );
        const defs = this.catalog.skillDefs();
        const gain = boosted(xp, skillEffect(defs, levels, 'glory')),
            earned = boosted(crests, skillEffect(defs, levels, 'hoard'));
        if (gain > 0)
            await this.rows(
                `UPDATE guilds g JOIN guilds_members m ON m.guild_id = g.id AND m.deleted_at IS NULL
                 SET g.xp = g.xp + ?, m.contributed = m.contributed + ?
                 WHERE m.player_id = ? AND g.id = ?`,
                [gain, gain, id, gid],
            );
        if (earned > 0) await this.rows('UPDATE players SET crests = crests + ? WHERE id = ?', [earned, id]);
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
        const rows = await this.rows<{
            mode: string;
            map: string;
            fairy: string;
            rival_fairy: string | null;
            rounds_won: number;
            rounds_lost: number;
            won: number;
            best_chain: number;
            trophy_delta: number;
            seconds: number;
            guardians: number;
            created_at: Date;
            replay: string | null;
            recorded: string | number | null;
        }>(
            `SELECT h.*, t.code AS mode, m.code AS map, f.code AS fairy, rf.code AS rival_fairy, r.code AS replay,
                r.recorded FROM (
                SELECT mode_id, map_id, fairy_id, rival_fairy_id, rounds_won, rounds_lost, won, best_chain,
                    trophy_delta, seconds, 0 AS guardians, replay_id, created_at
                FROM players_matches WHERE player_id = ? AND deleted_at IS NULL
                UNION ALL
                SELECT (SELECT id FROM types_modes WHERE code = 'endless'), map_id, fairy_id, NULL, 0, 0, 0,
                    best_chain, 0, seconds, guardians, replay_id, created_at
                FROM players_runs WHERE player_id = ? AND deleted_at IS NULL
             ) h JOIN types_modes t ON t.id = h.mode_id JOIN maps m ON m.id = h.map_id
                JOIN characters f ON f.id = h.fairy_id LEFT JOIN characters rf ON rf.id = h.rival_fairy_id
                LEFT JOIN players_replays r ON r.id = h.replay_id AND r.deleted_at IS NULL
             ORDER BY h.created_at DESC LIMIT ?`,
            [id, id, limit],
        );
        return rows.map(x => ({
            mode: x.mode,
            map: x.map,
            fairy: x.fairy,
            rivalFairy: x.rival_fairy,
            roundsWon: Number(x.rounds_won),
            roundsLost: Number(x.rounds_lost),
            won: !!Number(x.won),
            bestChain: Number(x.best_chain),
            trophyDelta: Number(x.trophy_delta),
            seconds: Number(x.seconds),
            guardians: Number(x.guardians),
            at: iso(x.created_at),
            replay: x.replay,
            recorded: x.recorded == null ? null : Number(x.recorded),
        }));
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
        const [mine] = await this.rows<{ best: number | null }>(
            'SELECT MAX(seconds) AS best FROM players_runs WHERE player_id = ? AND deleted_at IS NULL',
            [id],
        );
        if (mine?.best == null) return null;
        const best = Number(mine.best);
        // Every player's best: how many beat this one, and how many there are.
        const bests = `SELECT MAX(r.seconds) AS best FROM players_runs r
            JOIN players p ON p.id = r.player_id AND p.deleted_at IS NULL
            WHERE r.deleted_at IS NULL GROUP BY r.player_id`;
        const [ahead] = await this.rows<{ n: number | string }>(
            `SELECT COUNT(*) AS n FROM (${bests}) b WHERE b.best > ?`,
            [best],
        );
        const [all] = await this.rows<{ n: number | string }>(`SELECT COUNT(*) AS n FROM (${bests}) b`);
        return { rank: Number(ahead.n) + 1, players: Number(all.n), best };
    }

    /** The Endless leaderboard: each player's best run, best first. */
    async leaderboard(limit: number): Promise<LeaderEntry[]> {
        const rows = await this.rows<{
            player_id: number;
            name: string;
            seconds: number;
            guardians: number;
            fairy: string;
            map: string;
            created_at: Date;
        }>(
            `SELECT t.player_id, t.name, t.seconds, t.guardians, c.code AS fairy, m.code AS map, t.created_at FROM (
                SELECT r.player_id, p.name, r.seconds, r.guardians, r.fairy_id, r.map_id, r.created_at,
                    ROW_NUMBER() OVER (PARTITION BY r.player_id ORDER BY r.seconds DESC, r.id) AS rn
                FROM players_runs r JOIN players p ON p.id = r.player_id AND p.deleted_at IS NULL
                WHERE r.deleted_at IS NULL
             ) t JOIN characters c ON c.id = t.fairy_id JOIN maps m ON m.id = t.map_id
             WHERE t.rn = 1 ORDER BY t.seconds DESC, t.created_at LIMIT ?`,
            [limit],
        );
        return rows.map(x => ({
            playerId: Number(x.player_id),
            name: x.name,
            seconds: Number(x.seconds),
            guardians: Number(x.guardians),
            fairy: x.fairy,
            map: x.map,
            at: iso(x.created_at),
        }));
    }

    /**
     * The trophy ranking: the `limit` players with the most trophies (ties go to whoever joined first), where player
     * `id` stands among everyone with a record, and how many that is; or, with `friends`, the same among the player and
     * their friends alone.
     */
    async ranking(id: number, limit: number, friends = false): Promise<RankingResponse> {
        // The friends' board ranks only the player and those they're friends with.
        const among = friends
            ? ` AND (pp.player_id = ${Number(id)} OR pp.player_id IN (SELECT f.friend_id FROM players_friends f
                WHERE f.player_id = ${Number(id)} AND f.status = 'accepted' AND f.deleted_at IS NULL))`
            : '';
        const ranked = `FROM players_progress pp JOIN players p ON p.id = pp.player_id AND p.deleted_at IS NULL
            WHERE pp.deleted_at IS NULL${among}`;
        const rows = await this.rows<RankRowSql>(
            `SELECT pp.player_id, p.name, p.avatar, pp.trophies ${ranked} ORDER BY pp.trophies DESC, pp.player_id
             LIMIT ?`,
            [limit],
        );
        /** One row as a line of the ranking at place `rank`. */
        const entry = (x: RankRowSql, rank: number): RankEntry => ({
            rank,
            playerId: Number(x.player_id),
            name: x.name,
            avatar: x.avatar ?? 'pip',
            trophies: Number(x.trophies),
        });
        const top = rows.map((x, i) => entry(x, i + 1));
        const [all] = await this.rows<{ n: number | string }>(`SELECT COUNT(*) AS n ${ranked}`);
        let me = top.find(e => e.playerId === id) ?? null;
        if (!me) {
            const [mine] = await this.rows<RankRowSql>(
                `SELECT pp.player_id, p.name, p.avatar, pp.trophies ${ranked} AND pp.player_id = ?`,
                [id],
            );
            if (mine) {
                const t = Number(mine.trophies);
                const [ahead] = await this.rows<{ n: number | string }>(
                    `SELECT COUNT(*) AS n ${ranked} AND (pp.trophies > ? OR (pp.trophies = ? AND pp.player_id < ?))`,
                    [t, t, id],
                );
                me = entry(mine, Number(ahead.n) + 1);
            }
        }
        return { top, me, players: Number(all.n) };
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
        const [r] = await this.rows<{
            code: string;
            mode: string;
            map: string;
            version: string;
            seconds: number;
            data: unknown;
            created_at: Date;
            name: string;
        }>(
            `SELECT r.code, t.code AS mode, m.code AS map, r.version, r.seconds, r.data, r.created_at, p.name
             FROM players_replays r JOIN players p ON p.id = r.player_id
                JOIN types_modes t ON t.id = r.mode_id JOIN maps m ON m.id = r.map_id
             WHERE r.code = ? AND r.deleted_at IS NULL`,
            [code],
        );
        if (!r) return null;
        return {
            code: r.code,
            mode: r.mode,
            map: r.map,
            version: r.version,
            seconds: Number(r.seconds),
            name: r.name,
            at: iso(r.created_at),
            data: fromJson(r.data),
        };
    }

    /** The player's replays, newest first, without their recordings. */
    async listReplays(id: number, limit: number): Promise<ReplaySummary[]> {
        const rows = await this.rows<{
            code: string;
            mode: string;
            map: string;
            seconds: number;
            created_at: Date;
            recorded: string | number | null;
            fairies: unknown;
            wins: unknown;
        }>(
            `SELECT r.code, t.code AS mode, m.code AS map, r.seconds, r.created_at, r.recorded,
                JSON_EXTRACT(r.data, '$.fairies') AS fairies, JSON_EXTRACT(r.data, '$.wins') AS wins
             FROM players_replays r JOIN types_modes t ON t.id = r.mode_id JOIN maps m ON m.id = r.map_id
             WHERE r.player_id = ? AND r.deleted_at IS NULL ORDER BY r.id DESC LIMIT ?`,
            [id, limit],
        );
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
            mode: x.mode,
            map: x.map,
            seconds: Number(x.seconds),
            at: iso(x.created_at),
            fairies: pair<string>(x.fairies),
            wins: pair<number>(x.wins),
            recorded: x.recorded == null ? null : Number(x.recorded),
        }));
    }

    /** A chat channel's id by its code, if it's open (enabled and not deleted). */
    async channelId(code: string): Promise<number | null> {
        const [r] = await this.rows<{ id: number | string }>(
            'SELECT id FROM types_channels WHERE code = ? AND is_enabled = 1 AND deleted_at IS NULL',
            [code],
        );
        return r ? Number(r.id) : null;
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
             FROM players_messages c
             JOIN players p ON p.id = c.player_id AND p.deleted_at IS NULL
             WHERE c.channel_id = ? AND c.id > ? AND c.deleted_at IS NULL ORDER BY c.id DESC LIMIT ?`,
            [channel.id, after, limit],
        );
        return rows.reverse().map(x => ({
            id: Number(x.id),
            channel: channel.code,
            playerId: Number(x.player_id),
            name: x.name,
            body: x.body,
            at: iso(x.created_at),
            look: { avatar: x.avatar, frame: x.avatar_frame, bubble: x.chat_bubble },
        }));
    }

    /** A fairy's spritesheet (PNG bytes) by her code, or null when she has none. */
    async characterSheet(code: string): Promise<Buffer | null> {
        const [r] = await this.rows<{ sheet: Buffer | null }>(
            'SELECT sprite_sheet AS sheet FROM characters WHERE code = ? AND sprite_sheet IS NOT NULL',
            [code],
        );
        return r?.sheet ?? null;
    }

    /** A map's monster sheet (PNG bytes) by its code, or null when it has none. */
    async monsterSheet(code: string): Promise<Buffer | null> {
        const [r] = await this.rows<{ sheet: Buffer | null }>(
            'SELECT monster_sheet AS sheet FROM maps WHERE code = ? AND monster_sheet IS NOT NULL',
            [code],
        );
        return r?.sheet ?? null;
    }

    /** Close the connection. */
    close(): Promise<void> {
        return this.db.destroy();
    }
}
