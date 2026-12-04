import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Stop being friends. */
export class DeleteFriend implements IRequest {
    /** DELETE /api/me/friends/:id */
    async onRequest(ctx: RequestContext): Promise<void> {
        const them = ctx.otherId();
        await ctx.friends().remove(ctx.me.id, them);
        ctx.ok();
        ctx.notify([them], { t: 'friends' });
    }
}

defineRequest({ method: 'DELETE', path: '/me/friends/:id', handler: DeleteFriend });
