import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { HttpError } from '@server/helper/HttpError';

/** Send a friend today's gift of stardust. */
export class GiftFriend implements IRequest {
    /** POST /api/me/friends/:id/gift */
    async onRequest(ctx: RequestContext): Promise<void> {
        const them = ctx.otherId();
        if (!them) throw new HttpError(404, 'No such player');
        ctx.json(await ctx.friends().gift(ctx.me.id, them));
        ctx.notify([them], { t: 'friends' });
    }
}

defineRequest({ method: 'POST', path: '/me/friends/:id/gift', handler: GiftFriend });
