import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { HttpError } from '@server/helper/HttpError';

/** Turn down a friend request. */
export class DeclineFriend implements IRequest {
    /** POST /api/me/friends/:id/decline */
    async onRequest(ctx: RequestContext): Promise<void> {
        const them = ctx.otherId();
        if (!them) throw new HttpError(404, 'No such player');
        await ctx.friends().decline(ctx.me.id, them);
        ctx.ok();
        ctx.notify([them], { t: 'friends' });
    }
}

defineRequest({ method: 'POST', path: '/me/friends/:id/decline', handler: DeclineFriend });
