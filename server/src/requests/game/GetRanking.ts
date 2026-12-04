import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** The trophy ranking and the player's place in it; with board=friends, among the player and their friends. */
export class GetRanking implements IRequest {
    /** GET /api/me/ranking */
    async onRequest(ctx: RequestContext): Promise<void> {
        ctx.json(await ctx.db().ranking(ctx.me.id, ctx.limit(50, 200), ctx.query('board') === 'friends'));
    }
}

defineRequest({ method: 'GET', path: '/me/ranking', handler: GetRanking });
