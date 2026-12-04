import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { HttpError } from '@server/helper/HttpError';

/** Ask someone, by name or friend code, to be friends (if they'd asked first, they're friends at once). */
export class RequestFriend implements IRequest {
    /** POST /api/me/friends */
    async onRequest(ctx: RequestContext): Promise<void> {
        const raw = ctx.body.query,
            q = (typeof raw === 'string' || typeof raw === 'number' ? String(raw) : '').slice(0, 40);
        if (!q.trim()) throw new HttpError(400, 'Type a name or an ID');
        const f = ctx.friends(),
            found = await f.find(q);
        ctx.json(await f.request(ctx.me.id, found.id, found.name), 201);
        ctx.notify([found.id], { t: 'friends' });
    }
}

defineRequest({ method: 'POST', path: '/me/friends', handler: RequestFriend });
