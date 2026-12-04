// Everything a request works with: the repositories over the database (null without one), the catalog, the
// verifier that checks finished games, each player's turn to have results counted, the online matches and the
// games' live connections. main.ts makes one at start and hands it to every request.
import type { CatalogController } from '@server/controller/CatalogController';
import type { LiveController } from '@server/controller/LiveController';
import type { MatchController } from '@server/controller/MatchController';
import type { TurnsController } from '@server/controller/TurnsController';
import type { VerifierController } from '@server/controller/VerifierController';
import type { FriendsStore } from '@server/repository/FriendsStore';
import type { GuildsStore } from '@server/repository/GuildsStore';
import type { Store } from '@server/repository/Store';

/** The server's parts, as requests see them. */
export interface Services {
    store: Store | null;
    friends: FriendsStore | null;
    guilds: GuildsStore | null;
    verifier: VerifierController | null;
    catalog: CatalogController;
    turns: TurnsController;
    matches: MatchController;
    live: LiveController;
}
