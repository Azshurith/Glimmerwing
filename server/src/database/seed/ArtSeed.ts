// The art the database starts with: the game's own files (assets/, beside dist/). A fairy or map whose sheet is
// still empty gets the bundled one, and every monster on a bundled sheet gets a row; anything already there is
// left alone, so art changed in the database stays. (Emptying a sheet puts the bundled one back at the next start.)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { IsNull } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { Character, GameMap, Monster } from '@server/database/entities/Catalog';
import { FAIRIES } from '@/data/characters';
import { MAPS } from '@/data/maps';
import { bundledMonsters } from '@/data/monsters';
import type { MonsterKind, MonsterRole, SpriteAtlas } from '@/types';

/** The game's assets folder. */
const ASSETS = join(__dirname, '..', 'assets');

/** A bundled file's bytes, or null when it isn't there. */
function file(...path: string[]): Buffer | null {
    const p = join(ASSETS, ...path);
    return existsSync(p) ? readFileSync(p) : null;
}

/** Fill empty sheets and missing monsters from the game's own files. */
export async function seedArt(db: EntityManager): Promise<void> {
    for (const f of FAIRIES) {
        const s = f.sprite;
        const png = s?.file ? file(s.file) : null;
        if (!s || !png) continue;
        const atlas: SpriteAtlas = {
            cw: s.cw,
            ch: s.ch,
            bodyX: s.bodyX,
            bodyY: s.bodyY,
            scale: s.scale,
            anims: s.anims,
        };
        await db.update(Character, { code: f.id, spriteSheet: IsNull() }, { spriteSheet: png, spriteAtlas: atlas });
    }
    for (const m of MAPS) {
        const sheet = bundledMonsters(m.id);
        const png = sheet ? file('monsters', `${m.id}.png`) : null;
        if (!sheet || !png) continue;
        await db.update(
            GameMap,
            { code: m.id, monsterSheet: IsNull() },
            { monsterSheet: png, monsterCell: sheet.cell, monsterOverlayRow: sheet.overlay },
        );
        const map = await db.findOne(GameMap, { where: { code: m.id }, withDeleted: true });
        if (!map) continue;
        /** What a kind plays in a formation on this map, or null for one the sheet holds but never uses. */
        const role = (k: MonsterKind): MonsterRole | null =>
            k === sheet.big
                ? 'big'
                : k === sheet.shelled
                  ? 'shelled'
                  : k === sheet.spinner
                    ? 'spinner'
                    : sheet.roster.includes(k)
                      ? 'plain'
                      : null;
        const rows = (Object.entries(sheet.rows) as [MonsterKind, number][]).flatMap(([kind, row]) => {
            const r = role(kind);
            return r ? [{ mapId: map.id, code: kind, name: sheet.names[kind] ?? kind, role: r, sheetRow: row }] : [];
        });
        // Each monster once a map (by its code): one already there is left alone.
        if (rows.length) await db.createQueryBuilder().insert().into(Monster).values(rows).orIgnore().execute();
    }
}
