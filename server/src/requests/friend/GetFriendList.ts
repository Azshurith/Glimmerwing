import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** The player's friends (where each is), the requests sent to and by them, and who they've blocked. */
export class GetFriendList implements IRequest {
    /** GET /api/me/friends */
    async onRequest(ctx: RequestContext): Promise<void> {
        ctx.json(await ctx.friends().list(ctx.me.id));
    }
}

defineRequest({ method: 'GET', path: '/me/friends', handler: GetFriendList });
