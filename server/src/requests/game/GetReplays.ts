import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** The player's replays. */
export class GetReplays implements IRequest {
    /** GET /api/me/replays */
    async onRequest(ctx: RequestContext): Promise<void> {
        ctx.json(await ctx.db().listReplays(ctx.me.id, ctx.limit(20, 200)));
    }
}

defineRequest({ method: 'GET', path: '/me/replays', handler: GetReplays });
