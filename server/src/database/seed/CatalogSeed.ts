// The catalog's rows come from the game's own data: every fairy, map and mode the game has gets a row (enabled,
// numbered by the database, its `code` the game's id) if it hasn't one yet, and its texts where they're still empty;
// each fairy gets her name and words for each of her skills (characters_skills) and her stats (characters_stats)
// where she has none yet. Anything already there is left alone, so a fairy or map switched off stays off and words
// or stats changed in the database stay changed.
import type { EntityManager } from 'typeorm';
import {
    Character,
    CharacterSkill,
    CharacterStat,
    GameMap,
    ModeType,
    SkillRow,
    SkillType,
    StatType,
} from '@server/database/entities/Catalog';
import { FAIRY_SKILLS, STAT_KEYS } from '@server/helper/FairyRows';
import { FAIRIES } from '@/data/characters';
import { MAPS } from '@/data/maps';
import { MODES } from '@/data/modes';
import { stageFor } from '@/data/stages';

/** Add the catalog rows the game has and the database hasn't, and fill in empty texts and stats. */
export async function seedCatalog(db: EntityManager): Promise<void> {
    /** An insert that skips rows already there. */
    const add = () => db.createQueryBuilder().insert();
    await add()
        .into(Character)
        .values(FAIRIES.map(f => ({ code: f.id, name: f.name })))
        .orIgnore()
        .execute();
    await add()
        .into(GameMap)
        .values(MAPS.map(m => ({ code: m.id, name: m.name })))
        .orIgnore()
        .execute();
    await add()
        .into(ModeType)
        .values(Object.entries(MODES).map(([code, m]) => ({ code, name: m.name })))
        .orIgnore()
        .execute();
    const characters = await db.find(Character, { withDeleted: true });
    const characterId = new Map(characters.map(c => [c.code, c.id]));
    // The skills every fairy has (the 'character' kind; the migration made them).
    const kind = await db.findOne(SkillType, { where: { code: 'character' }, withDeleted: true });
    const skills = kind ? await db.find(SkillRow, { where: { typeId: kind.id }, withDeleted: true }) : [];
    const stats = await db.find(StatType, { withDeleted: true });
    for (const f of FAIRIES) {
        const id = characterId.get(f.id);
        if (id === undefined) continue;
        // Her text, if still empty, from the game's own.
        await db.update(Character, { id, blurb: '' }, { blurb: f.blurb });
        // Her name and words for each skill: a row for one she hasn't any for, and each still empty filled in.
        for (const s of skills) {
            const own = FAIRY_SKILLS[s.code]?.(f);
            if (!own) continue;
            await add()
                .into(CharacterSkill)
                .values({ characterId: id, skillId: s.id, ...own })
                .orIgnore()
                .execute();
            const where = { characterId: id, skillId: s.id };
            if (own.name) await db.update(CharacterSkill, { ...where, name: '' }, { name: own.name });
            if (own.description)
                await db.update(CharacterSkill, { ...where, description: '' }, { description: own.description });
        }
        // Each stat she hasn't one for (one already there is left as it is).
        const values = stats.flatMap(t => {
            const key = STAT_KEYS[t.code];
            return key ? [{ characterId: id, statId: t.id, value: f[key] }] : [];
        });
        if (values.length) await add().into(CharacterStat).values(values).orIgnore().execute();
    }
    for (const m of MAPS) await db.update(GameMap, { code: m.id, blurb: '' }, { blurb: stageFor(m.id).blurb });
    for (const [code, m] of Object.entries(MODES))
        await db.update(ModeType, { code, description: '' }, { description: m.description });
}
