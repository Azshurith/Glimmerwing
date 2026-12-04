// What a request handler works with: what was asked (over the game's WebSocket, or plain HTTP for the few served
// that way), how to answer it, the server's parts, and the player asking.
import { HttpError } from '@server/helper/HttpError';
import { int } from '@server/helper/Validate';
import type { FriendsStore } from '@server/repository/FriendsStore';
import type { GuildsStore } from '@server/repository/GuildsStore';
import type { Store } from '@server/repository/Store';
import type { PlayerRef, RequestAnswer, RequestInput, Services } from '@server/interfaces';

/** One request being answered. */
export class RequestContext {
    constructor(
        private readonly input: RequestInput,
        private readonly answer: RequestAnswer,
        readonly services: Services,
        private readonly player: PlayerRef | null,
    ) {}

    /** The signed-in player (only requests registered with `auth` have one). */
    get me(): PlayerRef {
        if (!this.player) throw new HttpError(401, 'Unknown player');
        return this.player;
    }

    /** The store, or a 503 when there's no database. */
    db(): Store {
        if (!this.services.store) throw new HttpError(503, 'No database');
        return this.services.store;
    }

    /** The friends repository, or a 503 when there's no database. */
    friends(): FriendsStore {
        if (!this.services.friends) throw new HttpError(503, 'No database');
        return this.services.friends;
    }

    /** The guilds repository, or a 503 when there's no database. */
    guilds(): GuildsStore {
        if (!this.services.guilds) throw new HttpError(503, 'No database');
        return this.services.guilds;
    }

    /** The JSON body as an object (empty when there was none). */
    get body(): Record<string, unknown> {
        const b = this.input.body;
        return (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
    }

    /** A path parameter, as a string. */
    param(name: string): string {
        return String(this.input.params[name] ?? '');
    }

    /** The other player (or guild) a path's `:id` names, or 0. */
    otherId(): number {
        return int(this.input.params.id, 1, 4e9, 0) || 0;
    }

    /** A query parameter. */
    query(name: string): unknown {
        return this.input.query[name];
    }

    /** The `after` query parameter: messages newer than this id. */
    after(): number {
        return int(this.input.query.after, 0, Number.MAX_SAFE_INTEGER);
    }

    /** The `limit` query parameter, 1 to `max`. */
    limit(def: number, max: number): number {
        return int(this.input.query.limit ?? def, 1, max, def);
    }

    /** Answer with JSON. */
    json(data: unknown, status = 200): void {
        this.answer.json(status, data);
    }

    /** Answer `{ok: true}`. */
    ok(): void {
        this.answer.json(200, { ok: true });
    }

    /** Answer with a file (a picture): only over HTTP, where a browser fetches it by URL. */
    file(type: string, data: Buffer, headers: Record<string, string> = {}): void {
        if (!this.answer.file) throw new HttpError(400, 'Only over HTTP');
        this.answer.file(type, data, headers);
    }

    /** The asker's address (for limits on making guests). */
    get ip(): string {
        return this.input.ip;
    }

    /** Send news to the players' open games at once (their live connections). */
    notify(ids: number[], msg: object): void {
        this.services.live.notify(ids, msg);
    }
}
