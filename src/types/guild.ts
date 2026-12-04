// Guilds: what the API hands out about them.
import type { FriendStatus } from './social';

/** A guild's banner: which cloth shape, emblem, frame, pattern and colour (indexes into data/guilds.ts). */
export interface GuildBanner {
    shape: number;
    emblem: number;
    frame: number;
    pattern: number;
    color: number;
}

/** A weekly guild quest: its code, what it asks, how much, and the XP it brings. */
export interface GuildQuestDef {
    code: 'wins' | 'trophies' | 'endless';
    name: string;
    target: number;
    xp: number;
}

/** A guild as the lists show it. */
export interface GuildSummary {
    id: number;
    name: string;
    tag: string;
    motto: string;
    level: number;
    xp: number;
    members: number;
    cap: number;
    /** All its members' trophies, its place by them, and its Guild War score this week. */
    trophies: number;
    rank: number;
    war: number;
    /** Whether anyone may join at once (or must ask). */
    open: boolean;
    banner: GuildBanner;
    leader: { id: number; name: string; avatar: string };
}

/** A member of a guild: who, their level and trophies, their role, where they are, and the XP they've brought. */
export interface GuildMember {
    id: number;
    name: string;
    avatar: string;
    level: number;
    trophies: number;
    role: GuildRole;
    status: FriendStatus;
    seen: string;
    contributed: number;
}

/** A member's standing: the leader, an officer (answers requests, keeps the notice), or a member. */
export type GuildRole = 'leader' | 'officer' | 'member';

/** Someone asking to join a guild. */
export interface GuildApplicant {
    id: number;
    name: string;
    avatar: string;
    level: number;
    trophies: number;
    at: string;
}

/** A weekly quest's progress. */
export interface GuildQuest extends GuildQuestDef {
    progress: number;
    done: boolean;
}

/** The guild skills, by their codes (see src/data/guild-skills.ts). */
export type GuildSkillCode = 'expansion' | 'bloom' | 'glory' | 'hoard' | 'quests' | 'drums' | 'golden';

/**
 * A guild skill as the types_skills catalog keeps it: its name and words; what it gives (`base` and `step` a level,
 * read as `label` and `unit`); its highest level and the EXP its first level takes; its place in the tree (column,
 * row) and the skills that must reach a level before it opens.
 */
export interface GuildSkillDef {
    code: GuildSkillCode;
    name: string;
    description: string;
    label: string;
    unit: string;
    base: number;
    step: number;
    max: number;
    exp: number;
    col: number;
    row: number;
    needs: { code: GuildSkillCode; level: number }[];
}

/** Where a guild stands with one skill: its level and the EXP it has toward the next. */
export interface GuildSkillState {
    code: GuildSkillCode;
    level: number;
    exp: number;
}

/** The player's own guild, in full. */
export interface MyGuild extends GuildSummary {
    notice: string;
    role: GuildRole;
    roster: GuildMember[];
    requests: GuildApplicant[];
    quests: GuildQuest[];
    /** Its place in this week's Guild War, and when the week ends. */
    warRank: number;
    weekEnds: string;
    /** Whether the player has claimed today's gift, and what it's worth. */
    giftClaimed: boolean;
    gift: number;
    /**
     * The guild's skills (those it has started), every skill there is (from the catalog), the one its leader or
     * officers have made its focus (the one members cooperate on), the player's crests, and how many of today's
     * cooperations they've used of how many.
     */
    skills: GuildSkillState[];
    skillDefs: GuildSkillDef[];
    focus: GuildSkillCode | null;
    crests: number;
    coopUsed: number;
    coopMax: number;
}

/** GET /api/me/guild: the player's guild (or null), and the guilds they've asked to join. */
export interface GuildMeResponse {
    guild: MyGuild | null;
    asked: (GuildSummary & { at: string })[];
}

/** A page of the guild list (GET /api/guilds). */
export interface GuildListResponse {
    guilds: GuildSummary[];
    total: number;
    page: number;
    pages: number;
}

/** A guild's public face (GET /api/guilds/<id>): it, its notice and its members. */
export interface GuildDetail extends GuildSummary {
    notice: string;
    roster: GuildMember[];
}

/** Which page of the guild screen is showing. */
export type GuildPage =
    | 'home'
    | 'members'
    | 'skills'
    | 'ranking'
    | 'quests'
    | 'benefits'
    | 'settings'
    | 'list'
    | 'create'
    | 'asked'
    | 'view'
    | 'banner';

/** What the guild screen draws. */
export interface GuildView {
    touch: boolean;
    page: GuildPage;
    /** The pages down the left (a member's, a guildless player's, or the banner builder's parts). */
    nav: string[];
    navAt: number;
    /** The player's guild in full, or null; the guilds they've asked to join. */
    mine: MyGuild | null;
    asked: (GuildSummary & { at: string })[];
    /** The guild list's page showing, how it's filtered and sorted (in words). */
    list: GuildListResponse | null;
    filter: string;
    sort: string;
    /** The guild being looked at, and how the player stands with it. */
    detail: GuildDetail | null;
    /** The members page's half: the members, or the requests to join. */
    sub: 'members' | 'requests';
    /** The first line of a list in view, the id of the part the keyboard is on, and the ⋯ menu. */
    start: number;
    focus: string;
    menu: { line: number; items: string[]; index: number } | null;
    /** What's in each text box (by its key), the one the page's input lies over, and whether the notice is open. */
    fields: Record<string, string>;
    live: string | null;
    editingNotice: boolean;
    /** The banner the builder shows, the part it's on, whether anyone may join (the create page and settings). */
    draft: GuildBanner;
    section: number;
    open: boolean;
    /** The player's stardust, a line of news (and whether it's good), and a line in place of a page (loading…). */
    stardust: number;
    note: string;
    noteGood: boolean;
    message: string;
    /** Actions waiting for a second press to be sure (leave, disband…). */
    confirm: string | null;
    /** The guild skill whose window is open over the skills page (null when none), and whether Cooperate is held. */
    skill: GuildSkillCode | null;
    holding: boolean;
}
