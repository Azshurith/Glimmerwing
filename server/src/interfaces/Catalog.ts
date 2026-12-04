// The catalog as the CatalogController keeps it.

import type { CharacterSkill, CharacterStat } from '@server/database/entities/Catalog';

/** One catalog table, both ways round: codes to ids and back, and which codes are switched off. */
export interface CatalogTable {
    ids: Map<string, number>;
    codes: Map<number, string>;
    off: Set<string>;
}

/** What every catalog row has: its id and code, whether it's switched on, and when it changed or was deleted. */
export interface CatalogRow {
    id: number;
    code: string;
    isEnabled: boolean;
    updatedAt: Date;
    deletedAt: Date | null;
}

/** A fairy's own name and words for one of her skills, as characters_skills keeps them ('' for the usual). */
export interface FairySkillText {
    name: string;
    description: string;
}

/** A fairy's skill and stat rows (characters_skills, characters_stats), with their kinds' codes by id, as read. */
export interface FairyRows {
    skills: CharacterSkill[];
    skillCode: Map<number, string>;
    stats: CharacterStat[];
    statCode: Map<number, string>;
}
