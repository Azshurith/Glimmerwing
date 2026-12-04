// Guild skills: the rules the game and the server share. A guild's skills grow by its members' cooperation: each
// cooperation spends a member's guild crests (earned by playing counted games while in a guild) to add EXP to the
// skill the leader or an officer has made the guild's focus, a few times a day. Skills sit in a tree (one opens once
// those before it reach a level) and only ever help outside a match: room for more members, bigger gifts, more XP,
// crests and Guild War score, so every match stays fair.
import type { GuildSkillCode, GuildSkillState } from '@/types';

/** A skill: what it's called, what it does, where it sits in the tree, what opens it and how far it goes. */
export interface GuildSkillDef {
    code: GuildSkillCode;
    name: string;
    blurb: string;
    /** The highest level it reaches. */
    max: number;
    /** Its place in the tree: the column (left to right) and the row (0 at the top, halves allowed). */
    col: number;
    row: number;
    /** The skills that must reach a level before it opens. */
    needs: { code: GuildSkillCode; level: number }[];
    /** The EXP its first level takes; each level after takes that much more again. */
    base: number;
    /** What its effect reads like at a level ("Members", "+20%"). */
    label: string;
    value: (level: number) => string;
}

/** A guild's room for members before Expansion, and what each level of it adds (up to 50 in all). */
export const GUILD_BASE_CAP = 5;
export const GUILD_CAP_STEP = 5;

/** How many cooperations a member has a day before Golden Crest, what one costs in crests, and the EXP it gives. */
export const COOP_DAILY = 10;
export const COOP_COST = 10;
export const COOP_EXP = 50;

/** The crests a member's counted game brings them: a match won or lost, a minute of an Endless run (up to 10). */
export const CRESTS = { win: 8, loss: 3, endlessPerMinute: 1, endlessMax: 10 } as const;

/** Every guild skill, in the tree's order. */
export const GUILD_SKILLS: GuildSkillDef[] = [
    {
        code: 'expansion',
        name: 'Expansion',
        blurb: 'Room for more members in the hall.',
        max: 9,
        col: 0,
        row: 0.5,
        needs: [],
        base: 400,
        label: 'Members',
        value: l => String(GUILD_BASE_CAP + l * GUILD_CAP_STEP),
    },
    {
        code: 'bloom',
        name: 'Gift Bloom',
        blurb: 'A bigger daily guild gift for every member.',
        max: 10,
        col: 0,
        row: 2.5,
        needs: [],
        base: 300,
        label: 'Daily gift',
        value: l => `+${l * 2} stardust`,
    },
    {
        code: 'glory',
        name: 'Shared Glory',
        blurb: 'More guild XP from every counted game.',
        max: 10,
        col: 1,
        row: 0,
        needs: [{ code: 'expansion', level: 2 }],
        base: 300,
        label: 'Guild XP',
        value: l => `+${l * 5}%`,
    },
    {
        code: 'hoard',
        name: 'Crest Hoard',
        blurb: 'More crests from every counted game.',
        max: 10,
        col: 1,
        row: 1,
        needs: [{ code: 'expansion', level: 2 }],
        base: 300,
        label: 'Crests',
        value: l => `+${l * 10}%`,
    },
    {
        code: 'quests',
        name: 'Quest Mastery',
        blurb: 'More XP from the weekly guild quests.',
        max: 5,
        col: 1,
        row: 2,
        needs: [{ code: 'bloom', level: 2 }],
        base: 400,
        label: 'Quest XP',
        value: l => `+${l * 10}%`,
    },
    {
        code: 'drums',
        name: 'War Drums',
        blurb: "A louder Guild War: more score from every member's win.",
        max: 5,
        col: 1,
        row: 3,
        needs: [{ code: 'bloom', level: 2 }],
        base: 400,
        label: 'War score',
        value: l => `+${l * 10}%`,
    },
    {
        code: 'golden',
        name: 'Golden Crest',
        blurb: 'More cooperations a day for every member.',
        max: 5,
        col: 2,
        row: 1.5,
        needs: [
            { code: 'glory', level: 3 },
            { code: 'hoard', level: 3 },
            { code: 'quests', level: 2 },
            { code: 'drums', level: 2 },
        ],
        base: 600,
        label: 'Cooperations',
        value: l => `${COOP_DAILY + l * 2} a day`,
    },
];

/** A skill by its code. */
export const guildSkill = (code: string): GuildSkillDef | undefined => GUILD_SKILLS.find(s => s.code === code);

/** The EXP skill `def` takes to go from `level` to the next. */
export const skillExpFor = (def: GuildSkillDef, level: number): number => def.base * (level + 1);

/** A guild's levels by skill code (0 for one it hasn't started). */
export function skillLevels(states: GuildSkillState[]): Record<GuildSkillCode, number> {
    const out = Object.fromEntries(GUILD_SKILLS.map(s => [s.code, 0])) as Record<GuildSkillCode, number>;
    for (const s of states) if (s.code in out) out[s.code] = s.level;
    return out;
}

/** Whether skill `def` is open, given the guild's levels. */
export const skillOpen = (def: GuildSkillDef, levels: Record<GuildSkillCode, number>): boolean =>
    def.needs.every(n => levels[n.code] >= n.level);

/** How many members a guild holds, from its Expansion level. */
export const guildCapFor = (levels: Record<GuildSkillCode, number>): number =>
    Math.min(50, GUILD_BASE_CAP + levels.expansion * GUILD_CAP_STEP);

/** How many cooperations a member has a day, from the guild's Golden Crest level. */
export const coopDaily = (levels: Record<GuildSkillCode, number>): number => COOP_DAILY + levels.golden * 2;

/** A whole number grown by `percent` per level (`level` levels of it). */
export const boosted = (n: number, percent: number, level: number): number =>
    Math.floor((n * (100 + percent * level)) / 100);

/**
 * Add `exp` to a skill at `level` with `have` EXP toward the next: the level it reaches, the EXP left toward the
 * next, and how much of `exp` it took (a maxed skill takes nothing more).
 */
export function addSkillExp(
    def: GuildSkillDef,
    level: number,
    have: number,
    exp: number,
): { level: number; exp: number; used: number } {
    let l = level,
        e = have,
        left = exp;
    while (left > 0 && l < def.max) {
        const need = skillExpFor(def, l) - e;
        if (left >= need) {
            left -= need;
            l++;
            e = 0;
        } else {
            e += left;
            left = 0;
        }
    }
    return { level: l, exp: l >= def.max ? 0 : e, used: exp - left };
}
