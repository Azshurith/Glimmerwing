import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { HttpError } from '@server/helper/HttpError';

/** Take back a friend request the player sent. */
export class CancelFriend implements IRequest {
    /** POST /api/me/friends/:id/cancel */
    async onRequest(ctx: RequestContext): Promise<void> {
        const them = ctx.otherId();
        if (!them) throw new HttpError(404, 'No such player');
        await ctx.friends().cancel(ctx.me.id, them);
        ctx.ok();
        ctx.notify([them], { t: 'friends' });
    }
}

defineRequest({ method: 'POST', path: '/me/friends/:id/cancel', handler: CancelFriend });
