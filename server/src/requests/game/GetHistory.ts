import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** The player's latest games, matches and Endless runs, each with its replay's code. */
export class GetHistory implements IRequest {
    /** GET /api/me/history */
    async onRequest(ctx: RequestContext): Promise<void> {
        ctx.json(await ctx.db().history(ctx.me.id, ctx.limit(30, 200)));
    }
}

defineRequest({ method: 'GET', path: '/me/history', handler: GetHistory });
