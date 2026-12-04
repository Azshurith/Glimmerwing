// The catalog's texts and stats (GET /api/catalog: the characters, maps and types_modes tables): the fairies'
// names, words and stats, the stages' names and blurbs, and the modes' names. The game shows its own until the
// server has answered (or what it said last time, kept in this browser), and the server's from then on. The server
// takes them on too, so online matches fly the database's stats; a match keeps the stats it began with.
import { FAIRIES, useCatalogFairy } from './characters';
import { MAPS } from './maps';
import { useCatalogModes } from './modes';
import { STAGES } from './stages';
import type { CatalogResponse } from '@/types';

/** Take on the catalog's texts and stats. */
export function useCatalogTexts(c: Pick<CatalogResponse, 'fairies' | 'maps' | 'modes'>): void {
    for (const f of FAIRIES) {
        const got = c.fairies?.[f.id];
        if (got) useCatalogFairy(f, got);
    }
    for (const m of MAPS) {
        const got = c.maps?.[m.id];
        if (!got) continue;
        if (got.name) m.name = got.name;
        const stage = STAGES.find(s => s.mapId === m.id);
        if (got.blurb && stage) stage.blurb = got.blurb;
    }
    useCatalogModes(c);
}
