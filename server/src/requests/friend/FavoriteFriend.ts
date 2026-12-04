import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Mark a friend as a favourite (listed first), or not. */
export class FavoriteFriend implements IRequest {
    /** PUT /api/me/friends/:id/favorite */
    async onRequest(ctx: RequestContext): Promise<void> {
        await ctx.friends().favorite(ctx.me.id, ctx.otherId(), !!ctx.body.favorite);
        ctx.ok();
    }
}

defineRequest({ method: 'PUT', path: '/me/friends/:id/favorite', handler: FavoriteFriend });
