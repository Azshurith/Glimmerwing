// The catalog's rows come from the game's own data: every fairy, map and mode the game has gets a row (enabled,
// numbered by the database, its `code` the game's id) if it hasn't one yet. Rows already there are left alone,
// so a fairy or map switched off stays off.
import type { EntityManager } from 'typeorm';
import { Character, GameMap, ModeType } from '@server/database/entities/Catalog';
import { FAIRIES } from '@/data/characters';
import { MAPS } from '@/data/maps';

/** The game's modes, as matches and replays name them. */
export const MODES: [string, string][] = [
    ['cpu', 'VS CPU'],
    ['versus', '2 Players'],
    ['endless', 'Endless'],
    ['online', 'Online'],
];

/** Add the catalog rows the game has and the database hasn't (a row already there, by its code, is left alone). */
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
        .values(MODES.map(([code, name]) => ({ code, name })))
        .orIgnore()
        .execute();
}
