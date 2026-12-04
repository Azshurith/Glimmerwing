// The few requests a browser fetches by plain URL under /api (the art's pictures, which an <img> loads and the
// browser keeps, and a health check), built from the registrations marked `http` (requests/register.ts). Everything
// else the game asks goes over its WebSocket (requests/system/RunRequest.ts), never through here.
import express from 'express';
import type { NextFunction, Request, RequestHandler, Response, Router } from 'express';
import { TOKEN, hashToken } from '@server/helper/Auth';
import { HttpError } from '@server/helper/HttpError';
import { RequestFactory } from '@server/requests/Request';
import { RequestContext } from '@server/requests/RequestContext';
import '@server/requests/register';
import type { BodySize, PlayerRef, RequestRegistration, Services } from '@server/interfaces';

/** How big a body each size takes. */
const LIMITS: Record<Exclude<BodySize, 'none'>, string> = { small: '64kb', settings: '16kb', replay: '4mb' };

/** The body parser a request needs, if any. */
function bodyParser(r: RequestRegistration): RequestHandler | null {
    const size = r.body ?? (r.method === 'POST' || r.method === 'PUT' ? 'small' : 'none');
    return size === 'none' ? null : express.json({ limit: LIMITS[size] });
}

/** The /api router. */
export function apiRouter(services: Services): Router {
    const api = express.Router();

    // Answers are never cached, and CORS is open: the API takes a bearer token, never cookies.
    api.use((req, res, next) => {
        res.set({ 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
        if (req.method !== 'OPTIONS') return next();
        res.set({
            'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'access-control-allow-headers': 'authorization, content-type',
            'access-control-max-age': '86400',
        });
        res.status(204).end();
    });

    /** The player the bearer token names, or a 401 (503 without a database). */
    const signedIn = async (req: Request): Promise<PlayerRef> => {
        if (!services.store) throw new HttpError(503, 'No database');
        const m = /^Bearer\s+(\S+)$/.exec(req.headers.authorization ?? '');
        const p = m && TOKEN.test(m[1]) ? await services.store.playerByToken(hashToken(m[1])) : null;
        if (!p) throw new HttpError(401, 'Unknown player');
        return p;
    };

    for (const r of RequestFactory.REQUESTS) {
        if (!r.http) continue;
        const route: RequestHandler = async (req, res) => {
            const player = r.auth === false ? null : await signedIn(req);
            const input = {
                body: req.body as unknown,
                params: req.params as Record<string, string>,
                query: req.query as Record<string, unknown>,
                ip: String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '')
                    .split(',')[0]
                    .trim(),
            };
            const answer = {
                json: (status: number, data: unknown) => void res.status(status).json(data),
                file: (type: string, data: Buffer, headers: Record<string, string>) => {
                    res.set({ 'content-type': type, ...headers });
                    res.send(data);
                },
            };
            await new r.handler().onRequest(new RequestContext(input, answer, services, player));
        };
        const handlers = [bodyParser(r), route].filter(h => h !== null);
        switch (r.method) {
            case 'GET':
                api.get(r.path, ...handlers);
                break;
            case 'POST':
                api.post(r.path, ...handlers);
                break;
            case 'PUT':
                api.put(r.path, ...handlers);
                break;
            case 'DELETE':
                api.delete(r.path, ...handlers);
                break;
        }
    }

    api.use(() => {
        throw new HttpError(404, 'Not found');
    });
    api.use((e: unknown, _req: Request, res: Response, _next: NextFunction) => {
        const err = e as { status?: number; type?: string };
        if (e instanceof HttpError) {
            res.status(e.status).json({ error: e.message, ...(e.stale ? { stale: true } : {}) });
        } else if (err.type === 'entity.too.large') {
            res.status(413).json({ error: 'Too large' });
        } else if (err.type === 'entity.parse.failed') {
            res.status(400).json({ error: 'Bad JSON' });
        } else {
            console.error('API error:', e);
            res.status(500).json({ error: 'Server error' });
        }
    });
    return api;
}
