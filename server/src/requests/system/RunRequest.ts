import { defineSocketRequest } from '@server/requests/SocketRequest';
import { RequestFactory } from '@server/requests/Request';
import { RequestContext } from '@server/requests/RequestContext';
import { playerForToken } from '@server/helper/Auth';
import { HttpError } from '@server/helper/HttpError';
import type { Connection } from '@server/network/Connection';
import type {
    BodySize,
    ISocketRequest,
    PlayerRef,
    RequestRegistration,
    Services,
    SocketContext,
} from '@server/interfaces';

/** How big a body each size takes (characters of JSON), as over HTTP. */
const LIMITS: Record<BodySize, number> = { none: 0, small: 64 * 1024, settings: 16 * 1024, replay: 4 * 1024 * 1024 };

/** Whether `body` is within what request `r` takes. */
function fits(r: RequestRegistration, body: unknown): boolean {
    if (body === undefined || body === null) return true;
    const size = r.body ?? (r.method === 'POST' || r.method === 'PUT' ? 'small' : 'none');
    return JSON.stringify(body).length <= Math.max(2, LIMITS[size]);
}

/**
 * Who's asking: the player logged in on this connection (requests/account/Login.ts), or the one a request's own
 * token names (looked up once per connection and token); else a 401 (503 without a database).
 */
async function asker(conn: Connection, services: Services, token: unknown): Promise<PlayerRef> {
    if (!services.store) throw new HttpError(503, 'No database');
    if (conn.asker && (token === undefined || token === conn.token)) return conn.asker;
    const p = await playerForToken(services.store, token);
    if (!p) throw new HttpError(401, 'Unknown player');
    conn.token = token as string;
    conn.asker = p;
    return p;
}

/**
 * Any request the game makes once logged in, over its WebSocket (`{t:'req', id, method, path, body?}`): the request
 * registered for that method and path answers it, as `{t:'res', id, status, data}`, exactly as it would over HTTP.
 */
export class RunRequest implements ISocketRequest {
    /** Find the request, check who's asking, run it and send its answer back. */
    async onRequest({ conn, msg, services }: SocketContext): Promise<void> {
        const id = msg.id;
        /** Send the answer, once. */
        let answered = false;
        const reply = (status: number, data: unknown) => {
            if (answered) return;
            answered = true;
            conn.send({ t: 'res', id, status, data });
        };
        try {
            if (typeof msg.method !== 'string' || typeof msg.path !== 'string') throw new HttpError(400, 'Bad request');
            const url = new URL(msg.path, 'http://game');
            const found = RequestFactory.match(msg.method, url.pathname);
            if (!found) throw new HttpError(404, 'Not found');
            const r = found.registration;
            if (!fits(r, msg.body)) throw new HttpError(413, 'Too large');
            const player = r.auth === false ? null : await asker(conn, services, msg.token);
            const input = {
                body: msg.body ?? {},
                params: found.params,
                query: Object.fromEntries(url.searchParams),
                ip: conn.ip,
            };
            await new r.handler().onRequest(new RequestContext(input, { json: reply }, services, player));
            reply(204, null);
        } catch (e) {
            if (e instanceof HttpError) reply(e.status, { error: e.message, ...(e.stale ? { stale: true } : {}) });
            else {
                console.error('Request error:', e);
                reply(500, { error: 'Server error' });
            }
        }
    }
}

defineSocketRequest({ name: 'req', handler: RunRequest });
