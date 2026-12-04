import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { HttpError } from '@server/helper/HttpError';

/** A replay by its code, to watch. */
export class GetReplay implements IRequest {
    /** GET /api/replays/:code */
    async onRequest(ctx: RequestContext): Promise<void> {
        const code = ctx.param('code');
        const r = /^[A-Z0-9]{10}$/.test(code) ? await ctx.db().getReplay(code) : null;
        if (!r) throw new HttpError(404, 'No such replay');
        ctx.json(r);
    }
}

defineRequest({ method: 'GET', path: '/replays/:code', handler: GetReplay, auth: false });
