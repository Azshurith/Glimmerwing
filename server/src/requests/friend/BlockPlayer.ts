import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { HttpError } from '@server/helper/HttpError';

/** Block someone: no more friendship or requests, and they never hear from the player. */
export class BlockPlayer implements IRequest {
    /** POST /api/me/friends/:id/block */
    async onRequest(ctx: RequestContext): Promise<void> {
        const them = ctx.otherId();
        if (!them) throw new HttpError(404, 'No such player');
        await ctx.friends().block(ctx.me.id, them);
        ctx.ok();
        ctx.notify([them], { t: 'friends' });
    }
}

defineRequest({ method: 'POST', path: '/me/friends/:id/block', handler: BlockPlayer });
