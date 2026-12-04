// Guild skills: the rules the game and the server share. A guild's skills grow by its members' cooperation: each
// cooperation spends a member's guild crests (earned by playing counted games while in a guild) to add EXP to the
// skill the leader or an officer has made the guild's focus, a few times a day. Skills sit in a tree (one opens once
// those before it reach a level) and only ever help outside a match: room for more members, bigger gifts, more XP,
// crests and Guild War score, so every match stays fair. The skills themselves live in the types_skills catalog
// (and types_skills_requirements), seeded from GUILD_SKILLS; the rules below take them as `defs`.
import type { GuildSkillCode, GuildSkillDef, GuildSkillState } from '@/types';

/** A guild's room for members before Expansion. */
export const GUILD_BASE_CAP = 5;

/** What a cooperation costs in crests, and the EXP it gives. */
export const COOP_COST = 10;
export const COOP_EXP = 50;

/** The crests a member's counted game brings them: a match won or lost, a minute of an Endless run (up to 10). */
export const CRESTS = { win: 8, loss: 3, endlessPerMinute: 1, endlessMax: 10 } as const;

/**
 * Every guild skill as the game ships it. The server seeds the catalog from these and then reads the catalog back,
 * so a skill's name, words, numbers, place in the tree and what opens it can be changed there (or the skill switched
 * off); what each skill does stays with its code.
 */
export const GUILD_SKILLS: GuildSkillDef[] = [
    {
        code: 'expansion',
        name: 'Expansion',
        description: 'Room for more members in the hall.',
        label: 'Members',
        unit: '',
        base: GUILD_BASE_CAP,
        step: 5,
        max: 9,
        exp: 400,
        col: 0,
        row: 0.5,
        needs: [],
    },
    {
        code: 'bloom',
        name: 'Gift Bloom',
        description: 'A bigger daily guild gift for every member.',
        label: 'Daily gift',
        unit: ' stardust',
        base: 0,
        step: 2,
        max: 10,
        exp: 300,
        col: 0,
        row: 2.5,
        needs: [],
    },
    {
        code: 'glory',
        name: 'Shared Glory',
        description: 'More guild XP from every counted game.',
        label: 'Guild XP',
        unit: '%',
        base: 0,
        step: 5,
        max: 10,
        exp: 300,
        col: 1,
        row: 0,
        needs: [{ code: 'expansion', level: 2 }],
    },
    {
        code: 'hoard',
        name: 'Crest Hoard',
        description: 'More crests from every counted game.',
        label: 'Crests',
        unit: '%',
        base: 0,
        step: 10,
        max: 10,
        exp: 300,
        col: 1,
        row: 1,
        needs: [{ code: 'expansion', level: 2 }],
    },
    {
        code: 'quests',
        name: 'Quest Mastery',
        description: 'More XP from the weekly guild quests.',
        label: 'Quest XP',
        unit: '%',
        base: 0,
        step: 10,
        max: 5,
        exp: 400,
        col: 1,
        row: 2,
        needs: [{ code: 'bloom', level: 2 }],
    },
    {
        code: 'drums',
        name: 'War Drums',
        description: "A louder Guild War: more score from every member's win.",
        label: 'War score',
        unit: '%',
        base: 0,
        step: 10,
        max: 5,
        exp: 400,
        col: 1,
        row: 3,
        needs: [{ code: 'bloom', level: 2 }],
    },
    {
        code: 'golden',
        name: 'Golden Crest',
        description: 'More cooperations a day for every member.',
        label: 'Cooperations',
        unit: ' a day',
        base: 10,
        step: 2,
        max: 5,
        exp: 600,
        col: 2,
        row: 1.5,
        needs: [
            { code: 'glory', level: 3 },
            { code: 'hoard', level: 3 },
            { code: 'quests', level: 2 },
            { code: 'drums', level: 2 },
        ],
    },
];

/** A skill by its code, among `defs` (the bundled ones unless said). */
export const guildSkill = (code: string, defs: GuildSkillDef[] = GUILD_SKILLS): GuildSkillDef | undefined =>
    defs.find(s => s.code === code);

/** The EXP skill `def` takes to go from `level` to the next. */
export const skillExpFor = (def: GuildSkillDef, level: number): number => def.exp * (level + 1);

/** What skill `def` gives at `level`: its base and a step a level (a count, or a percent for the boosts). */
export const skillAmount = (def: GuildSkillDef, level: number): number => def.base + def.step * level;

/** What skill `def` gives at `level`, in words ("20", "+4 stardust", "+15%", "14 a day"). */
export const skillValue = (def: GuildSkillDef, level: number): string =>
    `${def.base === 0 ? '+' : ''}${skillAmount(def, level)}${def.unit}`;

/** Each skill's level from the guild's started skills, 0 for the rest. */
export function skillLevels(states: GuildSkillState[]): Record<GuildSkillCode, number> {
    const out = Object.fromEntries(GUILD_SKILLS.map(s => [s.code, 0])) as Record<GuildSkillCode, number>;
    for (const s of states) if (s.code in out) out[s.code] = s.level;
    return out;
}

/** Whether skill `def` is open, given the guild's levels. */
export const skillOpen = (def: GuildSkillDef, levels: Record<GuildSkillCode, number>): boolean =>
    def.needs.every(n => levels[n.code] >= n.level);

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

/**
 * What the guild's `code` skill gives at its level among `defs`; a skill switched off (missing from `defs`) gives
 * what the bundled one does before its first level.
 */
export function skillEffect(
    defs: GuildSkillDef[],
    levels: Record<GuildSkillCode, number>,
    code: GuildSkillCode,
): number {
    const def = guildSkill(code, defs);
    if (def) return skillAmount(def, levels[code]);
    return guildSkill(code)?.base ?? 0;
}

/** How many members a guild holds, from its Expansion. */
export const guildCapFor = (defs: GuildSkillDef[], levels: Record<GuildSkillCode, number>): number =>
    Math.min(50, skillEffect(defs, levels, 'expansion'));

/** How many cooperations a member has a day, from the guild's Golden Crest. */
export const coopDaily = (defs: GuildSkillDef[], levels: Record<GuildSkillCode, number>): number =>
    skillEffect(defs, levels, 'golden');

/** A whole number grown by `percent` percent. */
export const boosted = (n: number, percent: number): number => Math.floor((n * (100 + percent)) / 100);
