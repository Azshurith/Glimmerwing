// Guilds: the rules the game and the server share. A guild's level comes from the XP its members bring in (each
// counted game, and the weekly quests), and it decides how many members the hall holds, how big the daily gift is
// and which banner frames are open. The week (quests and the Guild War) runs from Monday 00:00 UTC.
import type { GuildBanner, GuildQuestDef } from '@/types';

/** The highest guild level. */
export const GUILD_MAX_LEVEL = 20;

/** The XP a guild needs in all to reach `level` (level 1 needs none; level 10, 360,000). */
export function guildXpFor(level: number): number {
    return 4000 * (level - 1) * level;
}

/** The level a guild with `xp` is at. */
export function guildLevel(xp: number): number {
    let l = 1;
    while (l < GUILD_MAX_LEVEL && xp >= guildXpFor(l + 1)) l++;
    return l;
}

/** How many members a guild at `level` can hold. */
export const guildCap = (level: number): number => Math.min(50, 20 + level * 3);

/** The stardust each member's daily guild gift is worth at `level`. */
export const guildGift = (level: number): number => 5 + level;

/** The XP a member's counted game brings their guild: a match won or lost (and its trophies), an Endless run. */
export const GUILD_XP = { win: 120, loss: 30, perTrophy: 2, endlessPerMinute: 30 } as const;

/** The weekly quests: what the members do together this week, how much, and the XP it brings once done. */
export const GUILD_QUESTS: GuildQuestDef[] = [
    { code: 'wins', name: 'Win matches together', target: 40, xp: 6000 },
    { code: 'trophies', name: 'Earn trophies together', target: 800, xp: 6000 },
    { code: 'endless', name: 'Survive Endless (minutes)', target: 60, xp: 4000 },
];

/** What a guild gains as it grows: each perk opens at a level. */
export const GUILD_PERKS = [
    { level: 1, name: 'Guild Hall', text: 'Chat, a notice board and a banner of your own.' },
    { level: 1, name: 'Daily Gift', text: 'Each member claims 5 stardust a day, +1 for every level.' },
    { level: 2, name: 'Bigger Hall', text: 'Room for 3 more members with every level, up to 50.' },
    { level: 3, name: 'Laurel Frame', text: 'A laurel frame for the banner.' },
    { level: 5, name: 'Gilded Frame', text: 'A gilded frame for the banner.' },
    { level: 7, name: 'Crowned Frame', text: 'A crowned frame for the banner.' },
    { level: 9, name: 'Royal Frame', text: 'A royal frame for the banner.' },
    { level: 10, name: 'Champions', text: 'Your banner shines in every list.' },
] as const;

/** The banner's parts: its cloth's shape, the emblem on it, its frame, a pattern and its colour. */
export const BANNER_SHAPES = ['Shield', 'Swallowtail', 'Pennant', 'Tasselled', 'Rounded'] as const;
export const BANNER_EMBLEMS = [
    'Star',
    'Lily',
    'Lion',
    'Dragon',
    'Swords',
    'Wings',
    'Crown',
    'Laurel',
    'Eagle',
    'Rose',
    'Tower',
    'Moon',
] as const;
export const BANNER_FRAMES = ['None', 'Simple', 'Laurel', 'Gilded', 'Crowned', 'Royal'] as const;
export const BANNER_PATTERNS = ['Plain', 'Stripes', 'Chevron', 'Stars', 'Halves'] as const;
/** The cloth's colours: its light and dark tone. */
export const BANNER_COLORS = [
    ['#e8304a', '#7a0f22'],
    ['#3a5ce0', '#152a78'],
    ['#8a3ae0', '#3e1478'],
    ['#2fa84a', '#0f4a20'],
    ['#22b8c0', '#0a5058'],
    ['#f2b53a', '#8a5a0a'],
    ['#d8dce8', '#6a7290'],
    ['#3a3448', '#121018'],
] as const;

/** The guild level each banner frame opens at. */
export const frameLevel = (i: number): number => (i <= 1 ? 1 : i * 2 - 1);

/** A new guild's banner. */
export const DEFAULT_BANNER: GuildBanner = { shape: 0, emblem: 0, frame: 1, pattern: 0, color: 0 };

/** A banner made safe: every part a whole number in range (a frame the guild hasn't reached stays out). */
export function cleanBanner(b: unknown, level: number): GuildBanner {
    /** A whole number from `v`, in [0, n), or `d`. */
    const o = (b && typeof b === 'object' ? b : {}) as Partial<Record<keyof GuildBanner, unknown>>;
    const pick = (v: unknown, n: number, d: number) => {
        const k = Math.round(Number(v));
        return Number.isFinite(k) && k >= 0 && k < n ? k : d;
    };
    const frame = pick(o.frame, BANNER_FRAMES.length, 1);
    return {
        shape: pick(o.shape, BANNER_SHAPES.length, 0),
        emblem: pick(o.emblem, BANNER_EMBLEMS.length, 0),
        frame: frameLevel(frame) <= level ? frame : 1,
        pattern: pick(o.pattern, BANNER_PATTERNS.length, 0),
        color: pick(o.color, BANNER_COLORS.length, 0),
    };
}

/** When this week began (Monday 00:00 UTC), as a Date. */
export function weekStart(now = new Date()): Date {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d;
}

/** When this week ends (the next Monday 00:00 UTC): the Guild War's end and the quests' reset. */
export function weekEnd(now = new Date()): Date {
    const d = weekStart(now);
    d.setUTCDate(d.getUTCDate() + 7);
    return d;
}
