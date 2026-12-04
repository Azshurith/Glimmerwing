// The catalog's rows come from the game's own data: every fairy, map and mode the game has gets a row (enabled,
// numbered by the database, its `code` the game's id) if it hasn't one yet, and its texts and stats where they're
// still empty. Anything already there is left alone, so a fairy or map switched off stays off and words or stats
// changed in the database stay changed.
import { IsNull } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { Character, GameMap, ModeType } from '@server/database/entities/Catalog';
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
    for (const f of FAIRIES) {
        // Each text that's still empty, from the game's own.
        const code = f.id;
        await db.update(Character, { code, blurb: '' }, { blurb: f.blurb });
        await db.update(Character, { code, chargeName: '' }, { chargeName: f.chargeName });
        await db.update(Character, { code, bombName: '' }, { bombName: f.bomb.name });
        await db.update(Character, { code, guardianName: '' }, { guardianName: f.guardian.name });
        await db.update(Character, { code, extraName: '' }, { extraName: f.extra.name });
        if (f.skillText?.shot) await db.update(Character, { code, shotText: '' }, { shotText: f.skillText.shot });
        if (f.skillText?.bomb) await db.update(Character, { code, bombText: '' }, { bombText: f.skillText.bomb });
        await db.update(
            Character,
            { code, speed: IsNull() },
            {
                speed: f.speed,
                burst: f.burst,
                chargeTime: f.charge,
                hitbox: f.hitbox,
                feverTime: f.feverTime,
                counterBoost: f.counterBoost,
            },
        );
    }
    for (const m of MAPS) await db.update(GameMap, { code: m.id, blurb: '' }, { blurb: stageFor(m.id).blurb });
    for (const [code, m] of Object.entries(MODES))
        await db.update(ModeType, { code, description: '' }, { description: m.description });
}
