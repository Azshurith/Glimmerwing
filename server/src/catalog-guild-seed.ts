// The guild catalogs' rows come from the game's own data, like the fairies', maps' and modes': the members' roles
// (types_roles), the guild skills and what opens each (skills, skills_requirements) and the weekly quests (quests).
// A row the game has and the database hasn't is added; rows already there are left alone, so one changed or
// switched off in the database stays as it is.
import { GUILD_SKILLS } from '@/data/guild-skills';
import { GUILD_QUESTS } from '@/data/guilds';

/** Something that runs SQL: a DataSource, or a migration's QueryRunner. */
interface Runs {
    query(sql: string, args?: unknown[]): Promise<unknown>;
}

/** The members' roles, highest first: their code, name and place in that order. */
export const ROLES: [string, string, number][] = [
    ['leader', 'Leader', 1],
    ['officer', 'Officer', 2],
    ['member', 'Member', 3],
];

/** Add the guild catalog rows the game has and the database hasn't. */
export async function seedGuildCatalog(db: Runs): Promise<void> {
    await db.query(
        `INSERT IGNORE INTO types_roles (code, name, sort_order) VALUES ${ROLES.map(() => '(?, ?, ?)').join(', ')}`,
        ROLES.flat(),
    );
    await db.query(
        `INSERT IGNORE INTO skills (code, name, description, effect_label, effect_unit, effect_base,
            effect_step, max_level, base_exp, tree_col, tree_row)
         VALUES ${GUILD_SKILLS.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`,
        GUILD_SKILLS.flatMap(s => [
            s.code,
            s.name,
            s.description,
            s.label,
            s.unit,
            s.base,
            s.step,
            s.max,
            s.exp,
            s.col,
            s.row,
        ]),
    );
    // What opens each skill: only for a skill with none yet (one already there keeps the requirements it has).
    for (const s of GUILD_SKILLS) {
        if (!s.needs.length) continue;
        const [had] = (await db.query(
            `SELECT COUNT(*) AS n FROM skills_requirements x JOIN skills s ON s.id = x.skill_id WHERE s.code = ?`,
            [s.code],
        )) as { n: number | string }[];
        if (Number(had.n)) continue;
        for (const n of s.needs)
            await db.query(
                `INSERT IGNORE INTO skills_requirements (skill_id, requires_skill_id, level)
                 SELECT s.id, r.id, ? FROM skills s JOIN skills r ON r.code = ? WHERE s.code = ?`,
                [n.level, n.code, s.code],
            );
    }
    await db.query(
        `INSERT IGNORE INTO quests (code, name, target, xp, sort_order)
         VALUES ${GUILD_QUESTS.map(() => '(?, ?, ?, ?, ?)').join(', ')}`,
        GUILD_QUESTS.flatMap((q, i) => [q.code, q.name, q.target, q.xp, i + 1]),
    );
}
