// Guilds in MariaDB: the guilds, their banners and members (each with a role from types_roles), requests to join,
// daily gifts, weekly quests (from the quests catalog), guild skills (from the skills catalog, and the members'
// cooperations on them) and guild chat (players_messages on the 'guild' channel). The lists (place by members'
// trophies, this week's Guild War score) are worked out from every guild at once; there are few enough for that.
import type { DataSource } from 'typeorm';
import { cleanText } from '@server/helper/ChatFilter';
import { HttpError } from '@server/helper/HttpError';
import { statusOf } from '@server/controller/PresenceController';
import type { Catalog } from '@server/controller/Catalog';
import { DEFAULT_BANNER, cleanBanner, guildGift, guildLevel, weekEnd, weekStart } from '@/data/guilds';
import { playerLevel } from '@/data/levels';
import {
    COOP_COST,
    COOP_EXP,
    addSkillExp,
    boosted,
    coopDaily,
    guildCapFor,
    guildSkill,
    skillEffect,
    skillLevels,
    skillOpen,
} from '@/data/guild-skills';
import type {
    ChatMessage,
    GuildApplicant,
    GuildDetail,
    GuildListResponse,
    GuildMeResponse,
    GuildMember,
    GuildQuest,
    GuildBanner,
    GuildRole,
    GuildSkillCode,
    GuildSkillState,
    GuildSummary,
} from '@/types';

/** A guild as the summary query gives it. */
interface GuildSql {
    id: number;
    name: string;
    tag: string;
    motto: string;
    notice: string;
    xp: number | string;
    is_open: number;
    shape: number | null;
    emblem: number | null;
    frame: number | null;
    pattern: number | null;
    color: number | null;
    leader_id: number;
    leader_name: string;
    leader_avatar: string;
    members: number | string;
    trophies: number | string | null;
}

/** A member or applicant as the queries give them. */
interface PersonSql {
    id: number;
    name: string;
    avatar: string;
    seen_at: Date;
    trophies: number | null;
    best: number | null;
}

/** A guild with its private parts (notice) kept beside the summary. */
type Full = GuildSummary & { notice: string };

/** What a player may type for a guild's name, tag, motto and notice. */
const NAME = { min: 3, max: 20 };

/** How many guilds a page of the list shows. */
const PER_PAGE = 10;

/** A date column as ISO text. */
const iso = (d: Date | string) => new Date(d).toISOString();

/** Today's date (UTC), as MariaDB writes it. */
const today = () => new Date().toISOString().slice(0, 10);
/** This week's first day (UTC), as MariaDB writes it. */
const thisWeek = () => weekStart().toISOString().slice(0, 10);

/** Guilds, kept in MariaDB. */
export class GuildsStore {
    constructor(
        private db: DataSource,
        private catalog: Catalog,
    ) {}

    /** The guild skills switched on, as the catalog has them. */
    private get defs() {
        return this.catalog.skillDefs();
    }

    /** Rows of a raw query. */
    private rows<T>(sql: string, args: unknown[] = []): Promise<T[]> {
        return this.db.query(sql, args) as Promise<T[]>;
    }

    /** Every guild's skills it has started, by guild id. */
    private async skillsAll(): Promise<Map<number, GuildSkillState[]>> {
        const rows = await this.rows<{ guild_id: number; code: GuildSkillCode; level: number; exp: number }>(
            `SELECT g.guild_id, s.code, g.level, g.exp FROM guilds_skills g JOIN skills s ON s.id = g.skill_id
             WHERE g.deleted_at IS NULL`,
        );
        const out = new Map<number, GuildSkillState[]>();
        for (const r of rows) {
            if (!guildSkill(r.code)) continue;
            const id = Number(r.guild_id);
            const list = out.get(id) ?? [];
            list.push({ code: r.code, level: Number(r.level), exp: Number(r.exp) });
            out.set(id, list);
        }
        return out;
    }

    /** Guild `gid`'s skill levels (0 for those it hasn't started). */
    async levelsOf(gid: number): Promise<ReturnType<typeof skillLevels>> {
        return skillLevels((await this.skillsAll()).get(gid) ?? []);
    }

    /**
     * Every living guild, with its members' count and trophies, its place, this week's Guild War score (louder for
     * War Drums) and its room (from Expansion).
     */
    private async all(): Promise<Full[]> {
        const rows = await this.rows<GuildSql>(
            `SELECT g.id, g.name, g.tag, g.motto, g.notice, g.xp, g.is_open, g.leader_id,
                b.shape, b.emblem, b.frame, b.pattern, b.color,
                lp.name AS leader_name, lp.avatar AS leader_avatar,
                COUNT(m.id) AS members, COALESCE(SUM(pp.trophies), 0) AS trophies
             FROM guilds g
             JOIN players lp ON lp.id = g.leader_id
             LEFT JOIN guilds_banners b ON b.guild_id = g.id AND b.deleted_at IS NULL
             LEFT JOIN guilds_members m ON m.guild_id = g.id AND m.deleted_at IS NULL
             LEFT JOIN players_progress pp ON pp.player_id = m.player_id AND pp.deleted_at IS NULL
             WHERE g.deleted_at IS NULL
             GROUP BY g.id`,
        );
        const war = await this.rows<{ guild_id: number; war: number | string }>(
            `SELECT m.guild_id, SUM(CASE WHEN x.won THEN 10 + GREATEST(x.trophy_delta, 0) ELSE 0 END) AS war
             FROM guilds_members m
             JOIN players_matches x ON x.player_id = m.player_id AND x.created_at >= ? AND x.deleted_at IS NULL
             WHERE m.deleted_at IS NULL GROUP BY m.guild_id`,
            [weekStart()],
        );
        const wars = new Map(war.map(w => [Number(w.guild_id), Number(w.war)]));
        const skills = await this.skillsAll();
        const list: Full[] = rows.map(x => {
            const xp = Number(x.xp),
                level = guildLevel(xp),
                levels = skillLevels(skills.get(Number(x.id)) ?? []);
            return {
                id: Number(x.id),
                name: x.name,
                tag: x.tag,
                motto: x.motto,
                notice: x.notice,
                level,
                xp,
                members: Number(x.members),
                cap: guildCapFor(this.defs, levels),
                trophies: Number(x.trophies ?? 0),
                rank: 0,
                war: boosted(wars.get(Number(x.id)) ?? 0, skillEffect(this.defs, levels, 'drums')),
                open: !!Number(x.is_open),
                banner: cleanBanner(x.shape === null ? DEFAULT_BANNER : x, level),
                leader: { id: Number(x.leader_id), name: x.leader_name, avatar: x.leader_avatar },
            };
        });
        list.sort((a, b) => b.trophies - a.trophies || b.xp - a.xp || a.id - b.id);
        list.forEach((g, i) => (g.rank = i + 1));
        return list;
    }

    /** A guild's summary (without its notice). */
    private static summary(g: Full): GuildSummary {
        const { notice: _notice, ...rest } = g;
        return rest;
    }

    /**
     * A page of the guild list: searched by name or tag, filtered (all, those anyone may join at once, or those
     * with room) and sorted (by place, by this week's Guild War, or by level), `per` to a page.
     */
    async list(q: string, filter: string, sort: string, page: number, per = PER_PAGE): Promise<GuildListResponse> {
        let list = await this.all();
        const s = q
            .trim()
            .toLowerCase()
            .replace(/^\[|\]$/g, '');
        if (s) list = list.filter(g => g.name.toLowerCase().includes(s) || g.tag.toLowerCase() === s);
        if (filter === 'open') list = list.filter(g => g.open);
        else if (filter === 'room') list = list.filter(g => g.members < g.cap);
        if (sort === 'war') list.sort((a, b) => b.war - a.war || a.rank - b.rank);
        else if (sort === 'level') list.sort((a, b) => b.xp - a.xp || a.rank - b.rank);
        const pages = Math.max(1, Math.ceil(list.length / per)),
            p = Math.min(Math.max(1, page), pages);
        return {
            guilds: list.slice((p - 1) * per, p * per).map(g => GuildsStore.summary(g)),
            total: list.length,
            page: p,
            pages,
        };
    }

    /** The guild ranking: the first `limit` guilds by place (their members' trophies), and how many there are. */
    async top(limit: number): Promise<GuildListResponse> {
        const list = await this.all();
        return { guilds: list.slice(0, limit).map(g => GuildsStore.summary(g)), total: list.length, page: 1, pages: 1 };
    }

    /** A guild's members: leader first, then officers, then by the XP they've brought. */
    private async roster(gid: number): Promise<GuildMember[]> {
        const rows = await this.rows<PersonSql & { role: GuildRole; contributed: number | string }>(
            `SELECT p.id, p.name, p.avatar, p.seen_at, pp.trophies, pp.best_trophies AS best, r.code AS role,
                m.contributed
             FROM guilds_members m JOIN players p ON p.id = m.player_id AND p.deleted_at IS NULL
             JOIN types_roles r ON r.id = m.role_id
             LEFT JOIN players_progress pp ON pp.player_id = p.id AND pp.deleted_at IS NULL
             WHERE m.guild_id = ? AND m.deleted_at IS NULL
             ORDER BY r.sort_order, m.contributed DESC, p.name`,
            [gid],
        );
        return rows.map(x => ({
            id: Number(x.id),
            name: x.name,
            avatar: x.avatar,
            level: playerLevel(Number(x.best ?? 0)),
            trophies: Number(x.trophies ?? 0),
            role: x.role,
            status: statusOf(Number(x.id)),
            seen: iso(x.seen_at),
            contributed: Number(x.contributed),
        }));
    }

    /** A guild's public face: it, its notice and its members (404 if there's no such guild). */
    async detail(gid: number): Promise<GuildDetail> {
        const g = (await this.all()).find(x => x.id === gid);
        if (!g) throw new HttpError(404, 'No such guild');
        return { ...g, roster: await this.roster(gid) };
    }

    /** Which guild a player is in, and their role, or null. */
    async memberOf(pid: number): Promise<{ guild: number; role: GuildRole } | null> {
        const [r] = await this.rows<{ guild_id: number; role: GuildRole }>(
            `SELECT m.guild_id, r.code AS role FROM guilds_members m
             JOIN guilds g ON g.id = m.guild_id AND g.deleted_at IS NULL JOIN types_roles r ON r.id = m.role_id
             WHERE m.player_id = ? AND m.deleted_at IS NULL`,
            [pid],
        );
        return r ? { guild: Number(r.guild_id), role: r.role } : null;
    }

    /** The player's guild and role, or a 404 if they're in none. */
    private async mine(pid: number): Promise<{ guild: number; role: GuildRole }> {
        const m = await this.memberOf(pid);
        if (!m) throw new HttpError(404, "You're not in a guild");
        return m;
    }

    /** This week's quests for guild `gid`, crediting the XP of any newly finished (more with Quest Mastery). */
    private async quests(gid: number): Promise<GuildQuest[]> {
        const since = weekStart(),
            mastery = skillEffect(this.defs, await this.levelsOf(gid), 'quests');
        const [m] = await this.rows<{ wins: number | string | null; trophies: number | string | null }>(
            `SELECT SUM(x.won) AS wins, SUM(GREATEST(x.trophy_delta, 0)) AS trophies
             FROM players_matches x JOIN guilds_members m ON m.player_id = x.player_id AND m.deleted_at IS NULL
             WHERE m.guild_id = ? AND x.created_at >= ? AND x.deleted_at IS NULL`,
            [gid, since],
        );
        const [r] = await this.rows<{ seconds: number | string | null }>(
            `SELECT SUM(x.seconds) AS seconds
             FROM players_runs x JOIN guilds_members m ON m.player_id = x.player_id AND m.deleted_at IS NULL
             WHERE m.guild_id = ? AND x.created_at >= ? AND x.deleted_at IS NULL`,
            [gid, since],
        );
        const got = {
            wins: Number(m?.wins ?? 0),
            trophies: Number(m?.trophies ?? 0),
            endless: Math.floor(Number(r?.seconds ?? 0) / 60),
        };
        const out: GuildQuest[] = [];
        for (const q of this.catalog.questDefs()) {
            const progress = got[q.code];
            const done = progress >= q.target;
            if (done) {
                // The first time a guild is seen past the target this week, it's marked done and the XP given.
                const res = (await this.db.query(
                    `INSERT IGNORE INTO guilds_quests (guild_id, week, quest_id)
                     SELECT ?, ?, id FROM quests WHERE code = ?`,
                    [gid, thisWeek(), q.code],
                )) as { affectedRows?: number };
                if (Number(res.affectedRows) === 1)
                    await this.rows('UPDATE guilds SET xp = xp + ? WHERE id = ?', [boosted(q.xp, mastery), gid]);
            }
            out.push({ ...q, progress: Math.min(progress, q.target), done });
        }
        return out;
    }

    /** Everything the guild screen shows the player: their guild in full (or null), and the guilds they've asked. */
    async me(pid: number): Promise<GuildMeResponse> {
        const m = await this.memberOf(pid);
        const asked = await this.rows<{ guild_id: number; created_at: Date }>(
            'SELECT guild_id, created_at FROM guilds_requests WHERE player_id = ? AND deleted_at IS NULL',
            [pid],
        );
        if (!m) {
            const all = asked.length ? await this.all() : [];
            return {
                guild: null,
                asked: asked
                    .map(a => {
                        const g = all.find(x => x.id === Number(a.guild_id));
                        return g ? { ...GuildsStore.summary(g), at: iso(a.created_at) } : null;
                    })
                    .filter((x): x is GuildSummary & { at: string } => x !== null),
            };
        }
        const quests = await this.quests(m.guild);
        const all = await this.all();
        const g = all.find(x => x.id === m.guild);
        if (!g) return { guild: null, asked: [] };
        const warRank = [...all].sort((a, b) => b.war - a.war || a.rank - b.rank).findIndex(x => x.id === g.id) + 1;
        const requests =
            m.role === 'member'
                ? []
                : (
                      await this.rows<PersonSql & { created_at: Date }>(
                          `SELECT p.id, p.name, p.avatar, p.seen_at, pp.trophies, pp.best_trophies AS best, r.created_at
                           FROM guilds_requests r JOIN players p ON p.id = r.player_id AND p.deleted_at IS NULL
                           LEFT JOIN players_progress pp ON pp.player_id = p.id AND pp.deleted_at IS NULL
                           WHERE r.guild_id = ? AND r.deleted_at IS NULL ORDER BY r.created_at`,
                          [g.id],
                      )
                  ).map((x): GuildApplicant => ({
                      id: Number(x.id),
                      name: x.name,
                      avatar: x.avatar,
                      level: playerLevel(Number(x.best ?? 0)),
                      trophies: Number(x.trophies ?? 0),
                      at: iso(x.created_at),
                  }));
        const [gift] = await this.rows<{ id: number }>(
            'SELECT id FROM guilds_gifts WHERE player_id = ? AND day = ? AND deleted_at IS NULL',
            [pid, today()],
        );
        const skills = (await this.skillsAll()).get(g.id) ?? [],
            levels = skillLevels(skills);
        const [own] = await this.rows<{ crests: number; focus: string | null }>(
            `SELECT p.crests, s.code AS focus FROM players p JOIN guilds g ON g.id = ?
             LEFT JOIN skills s ON s.id = g.focus_skill_id WHERE p.id = ?`,
            [g.id, pid],
        );
        const [coop] = await this.rows<{ count: number }>(
            'SELECT count FROM guilds_cooperations WHERE player_id = ? AND day = ? AND deleted_at IS NULL',
            [pid, today()],
        );
        const focus = own?.focus && guildSkill(own.focus, this.defs) ? (own.focus as GuildSkillCode) : null;
        return {
            guild: {
                ...g,
                role: m.role,
                roster: await this.roster(g.id),
                requests,
                quests,
                warRank,
                weekEnds: weekEnd().toISOString(),
                giftClaimed: !!gift,
                gift: guildGift(g.level, skillEffect(this.defs, levels, 'bloom')),
                skills,
                skillDefs: this.defs,
                focus,
                crests: Number(own?.crests ?? 0),
                coopUsed: Number(coop?.count ?? 0),
                coopMax: coopDaily(this.defs, levels),
            },
            asked: [],
        };
    }

    /** A guild's name, made safe and checked (3 to 20 characters). */
    private static guildName(v: unknown): string {
        const s = cleanText(v, NAME.max);
        if (s.length < NAME.min) throw new HttpError(400, `A guild's name takes ${NAME.min} to ${NAME.max} letters`);
        return s;
    }

    /** A guild's tag: 2 to 4 letters or digits, in capitals. */
    private static tag(v: unknown): string {
        const s = (typeof v === 'string' ? v : '').trim().toUpperCase();
        if (!/^[A-Z0-9]{2,4}$/.test(s)) throw new HttpError(400, 'A tag is 2 to 4 letters or digits');
        return s;
    }

    /** Make the player a new guild, as its leader. */
    async create(pid: number, input: Record<string, unknown>): Promise<{ id: number }> {
        if (await this.memberOf(pid)) throw new HttpError(409, 'Leave your guild first');
        const name = GuildsStore.guildName(input.name),
            tag = GuildsStore.tag(input.tag),
            motto = cleanText(input.motto, 60);
        const banner = cleanBanner(input.banner ?? DEFAULT_BANNER, 1);
        let id: number;
        try {
            const r = (await this.db.query(
                `INSERT INTO guilds (name, tag, motto, leader_id, is_open, focus_skill_id)
                 VALUES (?, ?, ?, ?, ?, (SELECT id FROM skills WHERE code = 'expansion'))`,
                [name, tag, motto, pid, input.open === false ? 0 : 1],
            )) as { insertId?: number | string };
            id = Number(r.insertId);
        } catch (e) {
            if ((e as { code?: string }).code === 'ER_DUP_ENTRY') throw new HttpError(409, 'That name or tag is taken');
            throw e;
        }
        await this.saveBanner(id, banner);
        await this.enrol(id, pid, 'leader');
        return { id };
    }

    /** Keep guild `gid`'s banner (its one row in guilds_banners). */
    private async saveBanner(gid: number, b: GuildBanner): Promise<void> {
        await this.rows(
            `INSERT INTO guilds_banners (guild_id, shape, emblem, frame, pattern, color) VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE shape = VALUES(shape), emblem = VALUES(emblem), frame = VALUES(frame),
                pattern = VALUES(pattern), color = VALUES(color), deleted_at = NULL`,
            [gid, b.shape, b.emblem, b.frame, b.pattern, b.color],
        );
    }

    /** Put a player in a guild (their one membership row, reused), and drop every request they'd sent. */
    private async enrol(gid: number, pid: number, role: GuildRole): Promise<void> {
        await this.rows(
            `INSERT INTO guilds_members (guild_id, player_id, role_id)
             VALUES (?, ?, (SELECT id FROM types_roles WHERE code = ?))
             ON DUPLICATE KEY UPDATE guild_id = VALUES(guild_id), role_id = VALUES(role_id), contributed = 0,
                deleted_at = NULL, created_at = NOW()`,
            [gid, pid, role],
        );
        await this.rows('UPDATE guilds_requests SET deleted_at = NOW() WHERE player_id = ? AND deleted_at IS NULL', [
            pid,
        ]);
    }

    /** The player joins guild `gid` at once if it's open and has room, or else asks to. */
    async join(pid: number, gid: number): Promise<{ result: 'joined' | 'asked' }> {
        if (await this.memberOf(pid)) throw new HttpError(409, 'Leave your guild first');
        const g = (await this.all()).find(x => x.id === gid);
        if (!g) throw new HttpError(404, 'No such guild');
        if (g.members >= g.cap) throw new HttpError(409, `${g.name} is full`);
        if (g.open) {
            await this.enrol(gid, pid, 'member');
            return { result: 'joined' };
        }
        await this.rows(
            `INSERT INTO guilds_requests (guild_id, player_id) VALUES (?, ?)
             ON DUPLICATE KEY UPDATE deleted_at = NULL, created_at = NOW()`,
            [gid, pid],
        );
        return { result: 'asked' };
    }

    /** The player takes back their request to join guild `gid`. */
    async cancel(pid: number, gid: number): Promise<void> {
        await this.rows(
            'UPDATE guilds_requests SET deleted_at = NOW() WHERE guild_id = ? AND player_id = ? AND deleted_at IS NULL',
            [gid, pid],
        );
    }

    /**
     * The player leaves their guild. A leader hands it on to the longest-serving officer (or member) first; a
     * leader on their own disbands it.
     */
    async leave(pid: number): Promise<void> {
        const m = await this.mine(pid);
        if (m.role === 'leader') {
            const [next] = await this.rows<{ player_id: number }>(
                `SELECT m.player_id FROM guilds_members m JOIN types_roles r ON r.id = m.role_id
                 WHERE m.guild_id = ? AND m.player_id <> ? AND m.deleted_at IS NULL
                 ORDER BY r.sort_order, m.created_at LIMIT 1`,
                [m.guild, pid],
            );
            if (!next) {
                await this.disband(pid);
                return;
            }
            await this.setRole(m.guild, Number(next.player_id), 'leader');
        }
        await this.rows('UPDATE guilds_members SET deleted_at = NOW() WHERE player_id = ? AND deleted_at IS NULL', [
            pid,
        ]);
    }

    /** Make `pid` the guild's `role` (a new leader is written on the guild too). */
    private async setRole(gid: number, pid: number, role: GuildRole): Promise<void> {
        await this.rows(
            `UPDATE guilds_members SET role_id = (SELECT id FROM types_roles WHERE code = ?)
             WHERE guild_id = ? AND player_id = ? AND deleted_at IS NULL`,
            [role, gid, pid],
        );
        if (role === 'leader') await this.rows('UPDATE guilds SET leader_id = ? WHERE id = ?', [pid, gid]);
    }

    /** The leader disbands the guild: everyone leaves, and its name and tag are free again. */
    async disband(pid: number): Promise<void> {
        const m = await this.mine(pid);
        if (m.role !== 'leader') throw new HttpError(403, 'Only the leader can disband the guild');
        await this.rows('UPDATE guilds_members SET deleted_at = NOW() WHERE guild_id = ? AND deleted_at IS NULL', [
            m.guild,
        ]);
        await this.rows('UPDATE guilds_requests SET deleted_at = NOW() WHERE guild_id = ? AND deleted_at IS NULL', [
            m.guild,
        ]);
        await this.rows(
            `UPDATE guilds SET deleted_at = NOW(), name = LEFT(CONCAT('~', id, ' ', name), 32),
             tag = LEFT(CONCAT('~', id), 12) WHERE id = ?`,
            [m.guild],
        );
    }

    /**
     * Change the guild: its motto, whether anyone may join at once, its banner (the leader) and its notice (the
     * leader or an officer).
     */
    async update(pid: number, input: Record<string, unknown>): Promise<void> {
        const m = await this.mine(pid);
        if (m.role === 'member') throw new HttpError(403, 'Only the leader and officers can change the guild');
        const set: string[] = [],
            args: unknown[] = [];
        if (input.notice !== undefined) {
            set.push('notice = ?');
            args.push(cleanText(input.notice, 300, 6));
        }
        const leaderOnly = ['motto', 'open', 'banner', 'name', 'tag'].some(k => input[k] !== undefined);
        if (leaderOnly && m.role !== 'leader') throw new HttpError(403, 'Only the leader can change that');
        if (input.motto !== undefined) {
            set.push('motto = ?');
            args.push(cleanText(input.motto, 60));
        }
        if (input.open !== undefined) {
            set.push('is_open = ?');
            args.push(input.open ? 1 : 0);
        }
        if (input.banner !== undefined) {
            const g = (await this.all()).find(x => x.id === m.guild);
            await this.saveBanner(m.guild, cleanBanner(input.banner, g?.level ?? 1));
        }
        if (input.name !== undefined) {
            set.push('name = ?');
            args.push(GuildsStore.guildName(input.name));
        }
        if (input.tag !== undefined) {
            set.push('tag = ?');
            args.push(GuildsStore.tag(input.tag));
        }
        if (!set.length) return;
        try {
            await this.rows(`UPDATE guilds SET ${set.join(', ')} WHERE id = ?`, [...args, m.guild]);
        } catch (e) {
            if ((e as { code?: string }).code === 'ER_DUP_ENTRY') throw new HttpError(409, 'That name or tag is taken');
            throw e;
        }
    }

    /** The leader or an officer answers a request to join: in (if there's room) or not. */
    async answer(pid: number, who: number, accept: boolean): Promise<void> {
        const m = await this.mine(pid);
        if (m.role === 'member') throw new HttpError(403, 'Only the leader and officers answer requests');
        const [r] = await this.rows<{ id: number }>(
            'SELECT id FROM guilds_requests WHERE guild_id = ? AND player_id = ? AND deleted_at IS NULL',
            [m.guild, who],
        );
        if (!r) throw new HttpError(404, 'No such request');
        if (!accept) {
            await this.cancel(who, m.guild);
            return;
        }
        if (await this.memberOf(who)) {
            await this.cancel(who, m.guild);
            throw new HttpError(409, "They've joined another guild");
        }
        const g = (await this.all()).find(x => x.id === m.guild);
        if (g && g.members >= g.cap) throw new HttpError(409, 'The guild is full');
        await this.enrol(m.guild, who, 'member');
    }

    /**
     * The leader (or, for members only, an officer) manages a member: promote to officer, demote to member, remove
     * them, or (the leader) hand them the lead.
     */
    async manage(pid: number, who: number, action: string): Promise<void> {
        const m = await this.mine(pid);
        const them = await this.memberOf(who);
        if (them?.guild !== m.guild) throw new HttpError(404, "They're not in your guild");
        if (who === pid) throw new HttpError(400, "That's you!");
        const lead = m.role === 'leader';
        switch (action) {
            case 'promote':
            case 'demote':
                if (!lead) throw new HttpError(403, 'Only the leader can do that');
                await this.setRole(m.guild, who, action === 'promote' ? 'officer' : 'member');
                return;
            case 'transfer':
                if (!lead) throw new HttpError(403, 'Only the leader can do that');
                await this.setRole(m.guild, who, 'leader');
                await this.setRole(m.guild, pid, 'officer');
                return;
            case 'kick':
                if (!(lead || (m.role === 'officer' && them.role === 'member')))
                    throw new HttpError(403, "You can't remove them");
                await this.rows(
                    'UPDATE guilds_members SET deleted_at = NOW() WHERE player_id = ? AND deleted_at IS NULL',
                    [who],
                );
                return;
            default:
                throw new HttpError(404, 'Not found');
        }
    }

    /** The player claims today's guild gift: stardust, once a day. */
    async claimGift(pid: number): Promise<{ stardust: number }> {
        const m = await this.mine(pid);
        const g = (await this.all()).find(x => x.id === m.guild);
        const amount = guildGift(g?.level ?? 1, skillEffect(this.defs, await this.levelsOf(m.guild), 'bloom'));
        try {
            await this.rows('INSERT INTO guilds_gifts (guild_id, player_id, day, stardust) VALUES (?, ?, ?, ?)', [
                m.guild,
                pid,
                today(),
                amount,
            ]);
        } catch (e) {
            if ((e as { code?: string }).code === 'ER_DUP_ENTRY')
                throw new HttpError(409, "You've claimed today's gift");
            throw e;
        }
        await this.rows('UPDATE players SET stardust = stardust + ? WHERE id = ?', [amount, pid]);
        return { stardust: amount };
    }

    /**
     * The leader or an officer makes `code` the guild's focus: the skill its members cooperate on. It must be open
     * (the skills before it far enough along).
     */
    async setFocus(pid: number, code: unknown): Promise<void> {
        const m = await this.mine(pid);
        if (m.role === 'member') throw new HttpError(403, 'Only the leader and officers choose the focus');
        const def = typeof code === 'string' ? guildSkill(code, this.defs) : undefined;
        if (!def) throw new HttpError(400, 'No such skill');
        if (!skillOpen(def, await this.levelsOf(m.guild))) throw new HttpError(409, `${def.name} isn't open yet`);
        await this.rows('UPDATE guilds SET focus_skill_id = (SELECT id FROM skills WHERE code = ?) WHERE id = ?', [
            def.code,
            m.guild,
        ]);
    }

    /**
     * The player cooperates `times` times (1 to 10) on their guild's focus skill: each spends COOP_COST crests and
     * adds COOP_EXP to it, levelling it up as it fills, within today's cooperations. Answers with how many went in.
     */
    async cooperate(pid: number, times: unknown): Promise<{ done: number; code: GuildSkillCode; level: number }> {
        const m = await this.mine(pid);
        const want = Math.max(1, Math.min(10, Math.floor(Number(times) || 1)));
        return this.db.transaction(async t => {
            /** Rows of a raw query inside the transaction. */
            const q = <T>(sql: string, args: unknown[] = []) => t.query(sql, args) as Promise<T[]>;
            const [g] = await q<{ focus: string | null }>(
                `SELECT s.code AS focus FROM guilds g LEFT JOIN skills s ON s.id = g.focus_skill_id
                 WHERE g.id = ? AND g.deleted_at IS NULL FOR UPDATE`,
                [m.guild],
            );
            const defs = this.defs;
            const def = g?.focus ? guildSkill(g.focus, defs) : undefined;
            if (!def) throw new HttpError(409, 'Your guild has no focus skill yet');
            const states = await q<{ code: GuildSkillCode; level: number; exp: number }>(
                `SELECT s.code, g.level, g.exp FROM guilds_skills g JOIN skills s ON s.id = g.skill_id
                 WHERE g.guild_id = ? AND g.deleted_at IS NULL FOR UPDATE`,
                [m.guild],
            );
            const levels = skillLevels(states.map(s => ({ code: s.code, level: Number(s.level), exp: 0 })));
            if (!skillOpen(def, levels)) throw new HttpError(409, `${def.name} isn't open yet`);
            const cur = states.find(s => s.code === def.code);
            const level = Number(cur?.level ?? 0),
                have = Number(cur?.exp ?? 0);
            if (level >= def.max) throw new HttpError(409, `${def.name} is at its highest level`);
            const [coop] = await q<{ count: number }>(
                'SELECT count FROM guilds_cooperations WHERE player_id = ? AND day = ? FOR UPDATE',
                [pid, today()],
            );
            const [me] = await q<{ crests: number }>('SELECT crests FROM players WHERE id = ? FOR UPDATE', [pid]);
            const left = coopDaily(defs, levels) - Number(coop?.count ?? 0);
            if (left <= 0) throw new HttpError(409, "You've cooperated as much as you can today");
            const afford = Math.floor(Number(me?.crests ?? 0) / COOP_COST);
            if (afford <= 0) throw new HttpError(409, `Cooperating takes ${COOP_COST} crests`);
            // As many as were asked for, today allows, the crests pay for, and the skill still needs.
            let n = Math.min(want, left, afford);
            const grown = addSkillExp(def, level, have, n * COOP_EXP);
            n = Math.min(n, Math.ceil(grown.used / COOP_EXP));
            await q(
                `INSERT INTO guilds_skills (guild_id, skill_id, level, exp)
                 VALUES (?, (SELECT id FROM skills WHERE code = ?), ?, ?)
                 ON DUPLICATE KEY UPDATE level = VALUES(level), exp = VALUES(exp), deleted_at = NULL`,
                [m.guild, def.code, grown.level, grown.exp],
            );
            await q(
                `INSERT INTO guilds_cooperations (guild_id, player_id, day, count) VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE count = count + VALUES(count), guild_id = VALUES(guild_id),
                    deleted_at = NULL`,
                [m.guild, pid, today(), n],
            );
            await q('UPDATE players SET crests = crests - ? WHERE id = ?', [n * COOP_COST, pid]);
            return { done: n, code: def.code, level: grown.level };
        });
    }

    /** The guild chat's messages newer than id `after` (at most `limit`), oldest first. */
    async chat(pid: number, channel: number, after: number, limit: number): Promise<ChatMessage[]> {
        const m = await this.mine(pid);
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
             WHERE c.channel_id = ? AND c.guild_id = ? AND c.id > ? AND c.deleted_at IS NULL
             ORDER BY c.id DESC LIMIT ?`,
            [channel, m.guild, after, limit],
        );
        return rows.reverse().map(x => ({
            id: Number(x.id),
            channel: 'guild',
            playerId: Number(x.player_id),
            name: x.name,
            body: x.body,
            at: iso(x.created_at),
            look: { avatar: x.avatar, frame: x.avatar_frame, bubble: x.chat_bubble },
        }));
    }

    /** Post to the player's guild chat; answers with the message. */
    async post(pid: number, channel: number, body: string): Promise<ChatMessage> {
        const m = await this.mine(pid);
        const r = (await this.db.query(
            'INSERT INTO players_messages (channel_id, player_id, guild_id, body) VALUES (?, ?, ?, ?)',
            [channel, pid, m.guild, body],
        )) as { insertId?: number | string };
        const made = Number(r.insertId);
        const got = await this.chat(pid, channel, Number.isFinite(made) ? made - 1 : 0, 1);
        return got[got.length - 1];
    }
}
