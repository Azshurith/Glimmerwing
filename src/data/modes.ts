// The game modes the lobby's picker offers (Story Mode aside, which has no row yet), as the database names them:
// the game's own words until the server says, then the server's (its types_modes table).
import type { CatalogMode, CatalogResponse } from '@/types';

/** Each mode by its code: its name and the line under it on the picker. */
export const MODES: Record<string, CatalogMode> = {
    cpu: { name: 'VS CPU', description: 'Battle the computer' },
    versus: { name: '2 Players', description: 'Share a keyboard, pads or a tablet' },
    endless: { name: 'Endless', description: 'Survive alone as long as you can' },
    online: { name: 'Online Play', description: 'Find a rival or invite a friend' },
};

/** Take on the modes' names and lines as the database has them. */
export function useCatalogModes(c: Pick<CatalogResponse, 'modes'>): void {
    for (const [code, m] of Object.entries(c.modes ?? {}))
        if (MODES[code])
            MODES[code] = { name: m.name || MODES[code].name, description: m.description || MODES[code].description };
}
