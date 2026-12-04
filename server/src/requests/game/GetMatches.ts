import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** The player's latest matches. */
export class GetMatches implements IRequest {
    /** GET /api/me/matches */
    async onRequest(ctx: RequestContext): Promise<void> {
        ctx.json(await ctx.db().recentMatches(ctx.me.id, ctx.limit(20, 200)));
    }
}

defineRequest({ method: 'GET', path: '/me/matches', handler: GetMatches });
