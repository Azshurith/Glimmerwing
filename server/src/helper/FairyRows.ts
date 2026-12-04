// How a fairy's skills and stats sit in the database: characters_skills by the code of a 'character' skill, and
// characters_stats by the code of a types_stats row. Shared by the seed, which fills them from the game, and the
// catalog, which reads them back.
import type { FairySkillText } from '@server/interfaces';
import type { Fairy, FairyStats } from '@/types';

/** Each types_stats code, and the stat it is in the game. */
export const STAT_KEYS: Record<string, keyof FairyStats> = {
    speed: 'speed',
    burst: 'burst',
    charge_time: 'charge',
    hitbox: 'hitbox',
    fever_time: 'feverTime',
    counter_boost: 'counterBoost',
};

/** Each code of the skills every fairy has, and her name and words for it in the game's own data. */
export const FAIRY_SKILLS: Record<string, (f: Fairy) => FairySkillText> = {
    shot: f => ({ name: '', description: f.skillText?.shot ?? '' }),
    charge: f => ({ name: f.chargeName, description: '' }),
    bomb: f => ({ name: f.bomb.name, description: f.skillText?.bomb ?? '' }),
    guardian: f => ({ name: f.guardian.name, description: '' }),
    extra: f => ({ name: f.extra.name, description: '' }),
};
