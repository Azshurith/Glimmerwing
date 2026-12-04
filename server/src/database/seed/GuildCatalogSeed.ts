// The guild catalogs' rows come from the game's own data, like the fairies', maps' and modes': the members' roles
// (types_roles), the guild skills and what opens each (skills of the 'guild' kind, skills_requirements) and the
// weekly quests (quests of the 'guild' kind).
// A row the game has and the database hasn't is added; rows already there are left alone, so one changed or
// switched off in the database stays as it is.
import { In } from 'typeorm';
import type { EntityManager } from 'typeorm';
import {
    QuestRow,
    QuestType,
    RoleType,
    SkillRequirementRow,
    SkillRow,
    SkillType,
} from '@server/database/entities/Catalog';
import { GUILD_SKILLS } from '@/data/guild-skills';
import { GUILD_QUESTS } from '@/data/guilds';

/** The members' roles, highest first: their code, name and place in that order. */
export const ROLES: [string, string, number][] = [
    ['leader', 'Leader', 1],
    ['officer', 'Officer', 2],
    ['member', 'Member', 3],
];

/** Add the guild catalog rows the game has and the database hasn't. */
export async function seedGuildCatalog(db: EntityManager): Promise<void> {
    /** An insert that skips rows already there (by their unique code or pair). */
    const add = () => db.createQueryBuilder().insert();
    await add()
        .into(RoleType)
        .values(ROLES.map(([code, name, sortOrder]) => ({ code, name, sortOrder })))
        .orIgnore()
        .execute();
    // The guild kind of skill and of quest (types_skills, types_quests; the migration made them).
    const skillType = await db.findOne(SkillType, { where: { code: 'guild' }, withDeleted: true });
    const questType = await db.findOne(QuestType, { where: { code: 'guild' }, withDeleted: true });
    if (!skillType || !questType) return;
    await add()
        .into(SkillRow)
        .values(
            GUILD_SKILLS.map(s => ({
                typeId: skillType.id,
                code: s.code,
                name: s.name,
                description: s.description,
                effectLabel: s.label,
                effectUnit: s.unit,
                effectBase: s.base,
                effectStep: s.step,
                maxLevel: s.max,
                baseExp: s.exp,
                treeCol: s.col,
                treeRow: String(s.row),
            })),
        )
        .orIgnore()
        .execute();
    // What opens each skill: only for a skill with none yet (one already there keeps the requirements it has).
    const skills = await db.find(SkillRow, { where: { code: In(GUILD_SKILLS.map(s => s.code)) }, withDeleted: true });
    const idOf = new Map(skills.map(s => [s.code, s.id]));
    for (const s of GUILD_SKILLS) {
        const id = idOf.get(s.code);
        if (!s.needs.length || id === undefined) continue;
        if (await db.count(SkillRequirementRow, { where: { skillId: id }, withDeleted: true })) continue;
        const rows = s.needs.flatMap(n => {
            const requiresSkillId = idOf.get(n.code);
            return requiresSkillId === undefined ? [] : [{ skillId: id, requiresSkillId, level: n.level }];
        });
        if (rows.length) await add().into(SkillRequirementRow).values(rows).orIgnore().execute();
    }
    await add()
        .into(QuestRow)
        .values(
            GUILD_QUESTS.map((q, i) => ({
                typeId: questType.id,
                code: q.code,
                name: q.name,
                target: q.target,
                xp: q.xp,
                sortOrder: i + 1,
            })),
        )
        .orIgnore()
        .execute();
}
