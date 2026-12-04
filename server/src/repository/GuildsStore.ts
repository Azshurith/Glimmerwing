// Guilds in MariaDB, through the TypeORM entities: the guilds, their banners and members (each with a role from
// types_roles), requests to join, daily gifts, weekly quests (from the quests catalog), guild skills (from the
// skills catalog, and the members' cooperations on them) and guild chat (players_messages on the 'guild' channel).
// The lists (place by members' trophies, this week's Guild War score) are worked out from every guild at once;
// there are few enough for that.
import { In, IsNull, MoreThan, MoreThanOrEqual, Not } from 'typeorm';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import { messagesOf } from './Messages';
import type { CatalogController } from '@server/controller/CatalogController';
import { statusOf } from '@server/controller/PresenceController';
import { ChatRow } from '@server/database/entities/Chat';
import { EndlessRun } from '@server/database/entities/EndlessRun';
import {
    GuildBannerRow,
    GuildCooperationRow,
    GuildGiftRow,
    GuildMemberRow,
    GuildQuestRow,
    GuildRequestRow,
    GuildRow,
    GuildSkillRow,
} from '@server/database/entities/Guild';
import { MatchRow } from '@server/database/entities/Match';
import { Player } from '@server/database/entities/Player';
import { ProgressRow } from '@server/database/entities/Progress';
import { cleanText } from '@server/helper/ChatFilter';
import { HttpError } from '@server/helper/HttpError';
import type { GuildFull, GuildPerson } from '@server/interfaces';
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

/** Whether an error is a duplicate key (a name or tag taken, a gift already claimed). */
const duplicate = (e: unknown) => (e as { code?: string }).code === 'ER_DUP_ENTRY';

/** Guilds, kept in MariaDB. */
export class GuildsStore {
    private guilds: Repository<GuildRow>;
    private members: Repository<GuildMemberRow>;
    private requests: Repository<GuildRequestRow>;
    private chats: Repository<ChatRow>;

    constructor(
        private db: DataSource,
        private catalog: CatalogController,
    ) {
        this.guilds = db.getRepository(GuildRow);
        this.members = db.getRepository(GuildMemberRow);
        this.requests = db.getRepository(GuildRequestRow);
        this.chats = db.getRepository(ChatRow);
    }

    /** The guild skills switched on, as the catalog has them. */
    private get defs() {
        return this.catalog.skillDefs();
    }

    /** Started skills as the guild rules use them (only those the game knows), by their codes. */
    private states(rows: GuildSkillRow[]): GuildSkillState[] {
        return rows
            .map(r => ({ code: this.catalog.skillCode(r.skillId) as GuildSkillCode, level: r.level, exp: r.exp }))
            .filter(s => guildSkill(s.code));
    }

    /** Every guild's skills it has started, by guild id. */
    private async skillsAll(): Promise<Map<number, GuildSkillState[]>> {
        const rows = await this.db.getRepository(GuildSkillRow).find();
        const out = new Map<number, GuildSkillState[]>();
        for (const r of rows) out.set(r.guildId, [...(out.get(r.guildId) ?? []), ...this.states([r])]);
        return out;
    }

    /** Guild `gid`'s skill levels (0 for those it hasn't started). */
    async levelsOf(gid: number): Promise<ReturnType<typeof skillLevels>> {
        return skillLevels(this.states(await this.db.getRepository(GuildSkillRow).findBy({ guildId: gid })));
    }

    /** The players `ids` (those still playing) as a guild's lists show them. */
    private async people(ids: number[]): Promise<Map<number, GuildPerson>> {
        if (!ids.length) return new Map();
        const [players, progress] = await Promise.all([
            this.db.getRepository(Player).findBy({ id: In(ids) }),
            this.db.getRepository(ProgressRow).findBy({ playerId: In(ids) }),
        ]);
        const trophies = new Map(progress.map(p => [p.playerId, p]));
        return new Map(
            players.map(p => [
                p.id,
                {
                    id: p.id,
                    name: p.name,
                    avatar: p.avatar,
                    level: playerLevel(trophies.get(p.id)?.bestTrophies ?? 0),
                    trophies: trophies.get(p.id)?.trophies ?? 0,
                    seen: iso(p.seenAt),
                },
            ]),
        );
    }

    /**
     * Every living guild, with its members' count and trophies, its place, this week's Guild War score (louder for
     * War Drums) and its room (from Expansion).
     */
    private async all(): Promise<GuildFull[]> {
        const [guilds, banners, members, skills] = await Promise.all([
            this.guilds.find(),
            this.db.getRepository(GuildBannerRow).find(),
            this.members.find(),
            this.skillsAll(),
        ]);
        const ids = members.map(m => m.playerId);
        const [progress, leaders, wins] = await Promise.all([
            ids.length ? this.db.getRepository(ProgressRow).findBy({ playerId: In(ids) }) : [],
            guilds.length
                ? this.db.getRepository(Player).find({
                      where: { id: In(guilds.map(g => g.leaderId)) },
                      withDeleted: true,
                  })
                : [],
            // This week's wins by members: each is worth 10 to the Guild War, plus the trophies it brought.
            ids.length
                ? this.db.getRepository(MatchRow).find({
                      select: { playerId: true, trophyDelta: true },
                      where: { playerId: In(ids), won: true, createdAt: MoreThanOrEqual(weekStart()) },
                  })
                : [],
        ]);
        const trophies = new Map(progress.map(p => [p.playerId, p.trophies]));
        const guildOf = new Map(members.map(m => [m.playerId, m.guildId]));
        const war = new Map<number, number>();
        for (const w of wins) {
            const g = guildOf.get(w.playerId);
            if (g !== undefined) war.set(g, (war.get(g) ?? 0) + 10 + Math.max(0, w.trophyDelta));
        }
        const banner = new Map(banners.map(b => [b.guildId, b]));
        const leader = new Map(leaders.map(p => [p.id, p]));
        const list: GuildFull[] = guilds.flatMap(g => {
            const lead = leader.get(g.leaderId);
            if (!lead) return [];
            const mine = members.filter(m => m.guildId === g.id);
            const xp = Number(g.xp),
                level = guildLevel(xp),
                levels = skillLevels(skills.get(g.id) ?? []);
            return [
                {
                    id: g.id,
                    name: g.name,
                    tag: g.tag,
                    motto: g.motto,
                    notice: g.notice,
                    level,
                    xp,
                    members: mine.length,
                    cap: guildCapFor(this.defs, levels),
                    trophies: mine.reduce((n, m) => n + (trophies.get(m.playerId) ?? 0), 0),
                    rank: 0,
                    war: boosted(war.get(g.id) ?? 0, skillEffect(this.defs, levels, 'drums')),
                    open: !!g.isOpen,
                    banner: cleanBanner(banner.get(g.id) ?? DEFAULT_BANNER, level),
                    leader: { id: lead.id, name: lead.name, avatar: lead.avatar },
                },
            ];
        });
        list.sort((a, b) => b.trophies - a.trophies || b.xp - a.xp || a.id - b.id);
        list.forEach((g, i) => (g.rank = i + 1));
        return list;
    }

    /** A guild's summary (without its notice). */
    private static summary(g: GuildFull): GuildSummary {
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
        const rows = await this.members.findBy({ guildId: gid });
        const people = await this.people(rows.map(m => m.playerId));
        const c = this.catalog;
        return rows
            .flatMap(m => {
                const p = people.get(m.playerId);
                return p ? [{ m, p }] : [];
            })
            .sort(
                (a, b) =>
                    c.roleOrder(a.m.roleId) - c.roleOrder(b.m.roleId) ||
                    Number(b.m.contributed) - Number(a.m.contributed) ||
                    a.p.name.localeCompare(b.p.name),
            )
            .map(({ m, p }) => ({
                ...p,
                role: c.roleCode(m.roleId),
                status: statusOf(p.id),
                contributed: Number(m.contributed),
            }));
    }

    /** A guild's public face: it, its notice and its members (404 if there's no such guild). */
    async detail(gid: number): Promise<GuildDetail> {
        const g = (await this.all()).find(x => x.id === gid);
        if (!g) throw new HttpError(404, 'No such guild');
        return { ...g, roster: await this.roster(gid) };
    }

    /** Which guild a player is in (a living one), and their role, or null. */
    async memberOf(pid: number): Promise<{ guild: number; role: GuildRole } | null> {
        const m = await this.members.findOneBy({ playerId: pid });
        if (!m || !(await this.guilds.existsBy({ id: m.guildId }))) return null;
        return { guild: m.guildId, role: this.catalog.roleCode(m.roleId) };
    }

    /** The player's guild and role, or a 404 if they're in none. */
    private async mine(pid: number): Promise<{ guild: number; role: GuildRole }> {
        const m = await this.memberOf(pid);
        if (!m) throw new HttpError(404, "You're not in a guild");
        return m;
    }

    /** This week's quests for guild `gid`, crediting the XP of any newly finished (more with Quest Mastery). */
    private async quests(gid: number): Promise<GuildQuest[]> {
        const since = MoreThanOrEqual(weekStart()),
            mastery = skillEffect(this.defs, await this.levelsOf(gid), 'quests');
        const ids = (await this.members.find({ select: { playerId: true }, where: { guildId: gid } })).map(
            m => m.playerId,
        );
        const [matches, runs] = ids.length
            ? await Promise.all([
                  this.db.getRepository(MatchRow).find({
                      select: { won: true, trophyDelta: true },
                      where: { playerId: In(ids), createdAt: since },
                  }),
                  this.db.getRepository(EndlessRun).find({
                      select: { seconds: true },
                      where: { playerId: In(ids), createdAt: since },
                  }),
              ])
            : [[], []];
        const got = {
            wins: matches.filter(x => x.won).length,
            trophies: matches.reduce((n, x) => n + Math.max(0, x.trophyDelta), 0),
            endless: Math.floor(runs.reduce((n, x) => n + x.seconds, 0) / 60),
        };
        const out: GuildQuest[] = [];
        for (const q of this.catalog.questDefs()) {
            const progress = got[q.code];
            const done = progress >= q.target;
            if (done) {
                // The first time a guild is seen past the target this week, it's marked done and the XP given.
                const res = await this.db
                    .createQueryBuilder()
                    .insert()
                    .into(GuildQuestRow)
                    .values({ guildId: gid, week: thisWeek(), questId: this.catalog.questId(q.code) })
                    .orIgnore()
                    .execute();
                if (Number((res.raw as { affectedRows?: number }).affectedRows) === 1)
                    await this.guilds.increment({ id: gid }, 'xp', boosted(q.xp, mastery));
            }
            out.push({ ...q, progress: Math.min(progress, q.target), done });
        }
        return out;
    }

    /** Everything the guild screen shows the player: their guild in full (or null), and the guilds they've asked. */
    async me(pid: number): Promise<GuildMeResponse> {
        const m = await this.memberOf(pid);
        const asked = await this.requests.findBy({ playerId: pid });
        if (!m) {
            const all = asked.length ? await this.all() : [];
            return {
                guild: null,
                asked: asked
                    .map(a => {
                        const g = all.find(x => x.id === a.guildId);
                        return g ? { ...GuildsStore.summary(g), at: iso(a.createdAt) } : null;
                    })
                    .filter((x): x is GuildSummary & { at: string } => x !== null),
            };
        }
        const quests = await this.quests(m.guild);
        const all = await this.all();
        const g = all.find(x => x.id === m.guild);
        if (!g) return { guild: null, asked: [] };
        const warRank = [...all].sort((a, b) => b.war - a.war || a.rank - b.rank).findIndex(x => x.id === g.id) + 1;
        let requests: GuildApplicant[] = [];
        if (m.role !== 'member') {
            const waiting = await this.requests.find({ where: { guildId: g.id }, order: { createdAt: 'ASC' } });
            const people = await this.people(waiting.map(r => r.playerId));
            requests = waiting.flatMap(r => {
                const p = people.get(r.playerId);
                return p
                    ? [
                          {
                              id: p.id,
                              name: p.name,
                              avatar: p.avatar,
                              level: p.level,
                              trophies: p.trophies,
                              at: iso(r.createdAt),
                          },
                      ]
                    : [];
            });
        }
        const [gift, row, me, coop, skills] = await Promise.all([
            this.db.getRepository(GuildGiftRow).findOneBy({ playerId: pid, day: today() }),
            this.guilds.findOneBy({ id: g.id }),
            this.db.getRepository(Player).findOneBy({ id: pid }),
            this.db.getRepository(GuildCooperationRow).findOneBy({ playerId: pid, day: today() }),
            this.db.getRepository(GuildSkillRow).findBy({ guildId: g.id }),
        ]);
        const states = this.states(skills),
            levels = skillLevels(states);
        const code = row?.focusSkillId == null ? '' : this.catalog.skillCode(row.focusSkillId);
        const focus = code && guildSkill(code, this.defs) ? (code as GuildSkillCode) : null;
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
                skills: states,
                skillDefs: this.defs,
                focus,
                crests: me?.crests ?? 0,
                coopUsed: coop?.count ?? 0,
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
            const r = await this.guilds.insert({
                name,
                tag,
                motto,
                leaderId: pid,
                isOpen: input.open === false ? 0 : 1,
                focusSkillId: this.catalog.skillId('expansion'),
            });
            id = Number(r.identifiers[0]?.id);
        } catch (e) {
            if (duplicate(e)) throw new HttpError(409, 'That name or tag is taken');
            throw e;
        }
        await this.saveBanner(id, banner);
        await this.enrol(id, pid, 'leader');
        return { id };
    }

    /** Keep guild `gid`'s banner (its one row in guilds_banners). */
    private async saveBanner(gid: number, b: GuildBanner): Promise<void> {
        await this.db.getRepository(GuildBannerRow).upsert(
            {
                guildId: gid,
                shape: b.shape,
                emblem: b.emblem,
                frame: b.frame,
                pattern: b.pattern,
                color: b.color,
                deletedAt: null,
            },
            ['guildId'],
        );
    }

    /** Put a player in a guild (their one membership row, reused), and drop every request they'd sent. */
    private async enrol(gid: number, pid: number, role: GuildRole): Promise<void> {
        await this.members.upsert(
            {
                guildId: gid,
                playerId: pid,
                roleId: this.catalog.roleId(role),
                contributed: 0,
                deletedAt: null,
                createdAt: new Date(),
            },
            ['playerId'],
        );
        await this.requests.softDelete({ playerId: pid, deletedAt: IsNull() });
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
        await this.requests.upsert({ guildId: gid, playerId: pid, deletedAt: null, createdAt: new Date() }, [
            'guildId',
            'playerId',
        ]);
        return { result: 'asked' };
    }

    /** The player takes back their request to join guild `gid`. */
    async cancel(pid: number, gid: number): Promise<void> {
        await this.requests.softDelete({ guildId: gid, playerId: pid, deletedAt: IsNull() });
    }

    /**
     * The player leaves their guild. A leader hands it on to the longest-serving officer (or member) first; a
     * leader on their own disbands it.
     */
    async leave(pid: number): Promise<void> {
        const m = await this.mine(pid);
        if (m.role === 'leader') {
            const c = this.catalog;
            const [next] = (await this.members.findBy({ guildId: m.guild, playerId: Not(pid) })).sort(
                (a, b) =>
                    c.roleOrder(a.roleId) - c.roleOrder(b.roleId) ||
                    new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
            );
            if (!next) {
                await this.disband(pid);
                return;
            }
            await this.setRole(m.guild, next.playerId, 'leader');
        }
        await this.members.softDelete({ playerId: pid, deletedAt: IsNull() });
    }

    /** Make `pid` the guild's `role` (a new leader is written on the guild too). */
    private async setRole(gid: number, pid: number, role: GuildRole): Promise<void> {
        await this.members.update(
            { guildId: gid, playerId: pid, deletedAt: IsNull() },
            { roleId: this.catalog.roleId(role) },
        );
        if (role === 'leader') await this.guilds.update({ id: gid }, { leaderId: pid });
    }

    /** The leader disbands the guild: everyone leaves, and its name and tag are free again. */
    async disband(pid: number): Promise<void> {
        const m = await this.mine(pid);
        if (m.role !== 'leader') throw new HttpError(403, 'Only the leader can disband the guild');
        await this.members.softDelete({ guildId: m.guild, deletedAt: IsNull() });
        await this.requests.softDelete({ guildId: m.guild, deletedAt: IsNull() });
        const g = await this.guilds.findOneBy({ id: m.guild });
        if (!g) return;
        // Its name and tag are set aside as `~<id>`, so a new guild can take them.
        await this.guilds.update(
            { id: g.id },
            { name: `~${g.id} ${g.name}`.slice(0, 32), tag: `~${g.id}`.slice(0, 12), deletedAt: new Date() },
        );
    }

    /**
     * Change the guild: its motto, whether anyone may join at once, its banner (the leader) and its notice (the
     * leader or an officer).
     */
    async update(pid: number, input: Record<string, unknown>): Promise<void> {
        const m = await this.mine(pid);
        if (m.role === 'member') throw new HttpError(403, 'Only the leader and officers can change the guild');
        const set: Partial<GuildRow> = {};
        if (input.notice !== undefined) set.notice = cleanText(input.notice, 300, 6);
        const leaderOnly = ['motto', 'open', 'banner', 'name', 'tag'].some(k => input[k] !== undefined);
        if (leaderOnly && m.role !== 'leader') throw new HttpError(403, 'Only the leader can change that');
        if (input.motto !== undefined) set.motto = cleanText(input.motto, 60);
        if (input.open !== undefined) set.isOpen = input.open ? 1 : 0;
        if (input.banner !== undefined) {
            const g = (await this.all()).find(x => x.id === m.guild);
            await this.saveBanner(m.guild, cleanBanner(input.banner, g?.level ?? 1));
        }
        if (input.name !== undefined) set.name = GuildsStore.guildName(input.name);
        if (input.tag !== undefined) set.tag = GuildsStore.tag(input.tag);
        if (!Object.keys(set).length) return;
        try {
            await this.guilds.update({ id: m.guild }, set);
        } catch (e) {
            if (duplicate(e)) throw new HttpError(409, 'That name or tag is taken');
            throw e;
        }
    }

    /** The leader or an officer answers a request to join: in (if there's room) or not. */
    async answer(pid: number, who: number, accept: boolean): Promise<void> {
        const m = await this.mine(pid);
        if (m.role === 'member') throw new HttpError(403, 'Only the leader and officers answer requests');
        if (!(await this.requests.existsBy({ guildId: m.guild, playerId: who })))
            throw new HttpError(404, 'No such request');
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
                await this.members.softDelete({ playerId: who, deletedAt: IsNull() });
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
            await this.db
                .getRepository(GuildGiftRow)
                .insert({ guildId: m.guild, playerId: pid, day: today(), stardust: amount });
        } catch (e) {
            if (duplicate(e)) throw new HttpError(409, "You've claimed today's gift");
            throw e;
        }
        await this.db.getRepository(Player).increment({ id: pid }, 'stardust', amount);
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
        await this.guilds.update({ id: m.guild }, { focusSkillId: this.catalog.skillId(def.code) });
    }

    /**
     * The player cooperates `times` times (1 to 10) on their guild's focus skill: each spends COOP_COST crests and
     * adds COOP_EXP to it, levelling it up as it fills, within today's cooperations. Answers with how many went in.
     */
    async cooperate(pid: number, times: unknown): Promise<{ done: number; code: GuildSkillCode; level: number }> {
        const m = await this.mine(pid);
        const want = Math.max(1, Math.min(10, Math.floor(Number(times) || 1)));
        return this.db.transaction(async (t: EntityManager) => {
            /** Rows locked until the transaction ends, so two cooperations at once can't spend the same crests. */
            const lock = { mode: 'pessimistic_write' } as const;
            const g = await t.findOne(GuildRow, { where: { id: m.guild }, lock });
            const defs = this.defs;
            const code = g?.focusSkillId == null ? '' : this.catalog.skillCode(g.focusSkillId);
            const def = code ? guildSkill(code, defs) : undefined;
            if (!def) throw new HttpError(409, 'Your guild has no focus skill yet');
            const states = this.states(await t.find(GuildSkillRow, { where: { guildId: m.guild }, lock }));
            const levels = skillLevels(states.map(s => ({ ...s, exp: 0 })));
            if (!skillOpen(def, levels)) throw new HttpError(409, `${def.name} isn't open yet`);
            const cur = states.find(s => s.code === def.code);
            const level = cur?.level ?? 0,
                have = cur?.exp ?? 0;
            if (level >= def.max) throw new HttpError(409, `${def.name} is at its highest level`);
            const coop = await t.findOne(GuildCooperationRow, {
                where: { playerId: pid, day: today() },
                withDeleted: true,
                lock,
            });
            const me = await t.findOne(Player, { where: { id: pid }, lock });
            const used = coop && !coop.deletedAt ? coop.count : 0;
            const left = coopDaily(defs, levels) - used;
            if (left <= 0) throw new HttpError(409, "You've cooperated as much as you can today");
            const afford = Math.floor((me?.crests ?? 0) / COOP_COST);
            if (afford <= 0) throw new HttpError(409, `Cooperating takes ${COOP_COST} crests`);
            // As many as were asked for, today allows, the crests pay for, and the skill still needs.
            let n = Math.min(want, left, afford);
            const grown = addSkillExp(def, level, have, n * COOP_EXP);
            n = Math.min(n, Math.ceil(grown.used / COOP_EXP));
            await t.upsert(
                GuildSkillRow,
                {
                    guildId: m.guild,
                    skillId: this.catalog.skillId(def.code),
                    level: grown.level,
                    exp: grown.exp,
                    deletedAt: null,
                },
                ['guildId', 'skillId'],
            );
            await t.upsert(
                GuildCooperationRow,
                { guildId: m.guild, playerId: pid, day: today(), count: used + n, deletedAt: null },
                ['playerId', 'day'],
            );
            await t.decrement(Player, { id: pid }, 'crests', n * COOP_COST);
            return { done: n, code: def.code, level: grown.level };
        });
    }

    /** The guild chat's messages newer than id `after` (at most `limit`), oldest first. */
    async chat(pid: number, channel: number, after: number, limit: number): Promise<ChatMessage[]> {
        const m = await this.mine(pid);
        const rows = await this.chats.find({
            where: { channelId: channel, guildId: m.guild, id: MoreThan(String(after)) },
            order: { id: 'DESC' },
            take: limit,
        });
        return messagesOf(this.db, rows, 'guild');
    }

    /** Everyone in the player's guild, the player included (none without a guild). */
    async memberIds(pid: number): Promise<number[]> {
        const mine = await this.members.findOneBy({ playerId: pid });
        if (!mine) return [];
        const all = await this.members.find({ select: { playerId: true }, where: { guildId: mine.guildId } });
        return all.map(m => m.playerId);
    }

    /** Post to the player's guild chat; answers with the message. */
    async post(pid: number, channel: number, body: string): Promise<ChatMessage> {
        const m = await this.mine(pid);
        const r = await this.chats.insert({ channelId: channel, playerId: pid, guildId: m.guild, body });
        const made = Number(r.identifiers[0]?.id);
        const got = await this.chat(pid, channel, Number.isFinite(made) ? made - 1 : 0, 1);
        return got[got.length - 1];
    }
}
