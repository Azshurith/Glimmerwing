import { defineRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import type { IRequest } from '@server/interfaces';

/** Everyone's best Endless runs. */
export class GetEndlessLeaderboard implements IRequest {
    /** GET /api/leaderboard/endless */
    async onRequest(ctx: RequestContext): Promise<void> {
        ctx.json(await ctx.db().leaderboard(ctx.limit(10, 100)));
    }
}

defineRequest({ method: 'GET', path: '/leaderboard/endless', handler: GetEndlessLeaderboard, auth: false });
