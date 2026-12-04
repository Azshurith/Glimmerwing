import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { HttpError } from '@server/helper/HttpError';

/** Accept a friend request: friends both ways, and the asker hears at once. */
export class AcceptFriend implements IRequest {
    /** POST /api/me/friends/:id/accept */
    async onRequest(ctx: RequestContext): Promise<void> {
        const them = ctx.otherId();
        if (!them) throw new HttpError(404, 'No such player');
        await ctx.friends().accept(ctx.me.id, them);
        ctx.ok();
        ctx.notify([them], { t: 'friends' });
    }
}

defineRequest({ method: 'POST', path: '/me/friends/:id/accept', handler: AcceptFriend });
