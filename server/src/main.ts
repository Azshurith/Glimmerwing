// Glimmerwing server: Express for the page and the API, TypeORM over MariaDB for the saves, and the WebSocket for
// online matches and the games' live connections, on the same port. Built by build.mjs as dist/server.cjs (with
// dist/verify-worker.cjs beside it):
//
//   npm run server          # listens on PORT or 8787
//
// Laid out by what each part is:
//   requests/    one class per request: HTTP (defineRequest) and WebSocket messages (defineSocketRequest),
//                by area (account, game, chat, friend, guild, match, live, system), all listed in register.ts
//   network/     the HTTP server and its /api router, and the WebSocket server and its connections
//   controller/  what runs in memory: the catalog, the verifier, online matches, live connections, presence
//   repository/  the queries over the database (players and their games, friends, guilds)
//   database/    TypeORM: the data source, entities, migrations and the catalog seeds
//   helper/      small shared rules: validation, tokens, rate limits, the chat filter, HTTP errors
//   worker/      the worker thread that checks finished games
//
// It serves dist/index.html at "/", the API at "/api" and the WebSocket at "/ws". With DB_HOST set it connects to
// MariaDB, runs the migrations and adds the catalog rows the game has; without one the API answers 503 and the
// game keeps its saves in the browser.
import 'reflect-metadata';
import { createServer } from 'node:http';
import { CatalogController } from '@server/controller/CatalogController';
import { LiveController } from '@server/controller/LiveController';
import { MatchController } from '@server/controller/MatchController';
import { TurnsController } from '@server/controller/TurnsController';
import { VerifierController } from '@server/controller/VerifierController';
import { openDatabase } from '@server/database/DataSource';
import { apiRouter } from '@server/network/ApiRouter';
import { createApp } from '@server/network/HttpServer';
import { WebSocketServer } from '@server/network/WebSocketServer';
import { FriendsStore } from '@server/repository/FriendsStore';
import { GuildsStore } from '@server/repository/GuildsStore';
import { Store } from '@server/repository/Store';
import type { Services } from '@server/interfaces';

const PORT = Number(process.env.PORT) || 8787;

/** Start everything. */
async function main(): Promise<void> {
    const db = process.env.DB_HOST ? await openDatabase() : null;
    const catalog = new CatalogController(db);
    await catalog.refresh();
    const store = db ? new Store(db, catalog) : null;
    const friends = db ? new FriendsStore(db) : null;
    const guilds = db ? new GuildsStore(db, catalog) : null;
    catalog.watch();
    const verifier = store ? VerifierController.create() : null;
    const turns = new TurnsController();
    const services: Services = {
        store,
        friends,
        guilds,
        verifier,
        catalog,
        turns,
        matches: new MatchController(store, turns, catalog),
        live: new LiveController(store, friends),
    };

    let sockets: WebSocketServer | null = null;
    const app = createApp(apiRouter(services), () => sockets?.counts ?? {});
    const server = createServer(app);
    sockets = new WebSocketServer(server, services);
    server.listen(PORT, () =>
        console.warn(
            `Glimmerwing server on http://localhost:${PORT}  (WebSocket at /ws for play and every request, pictures at /api/art, ` +
                `${store ? 'saves in MariaDB' : 'no database: saves stay in the browser'})`,
        ),
    );

    // Close the database cleanly when docker stops the container.
    for (const sig of ['SIGINT', 'SIGTERM'] as const)
        process.on(sig, () => {
            sockets?.stop();
            services.matches.stop();
            catalog.stop();
            server.close();
            void Promise.allSettled([store?.close(), verifier?.close()]).finally(() => process.exit(0));
        });
}

main().catch((e: unknown) => {
    console.error('The server could not start:', e);
    process.exit(1);
});
