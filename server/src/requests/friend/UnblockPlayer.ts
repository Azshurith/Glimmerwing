import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Unblock someone. */
export class UnblockPlayer implements IRequest {
    /** DELETE /api/me/blocks/:id */
    async onRequest(ctx: RequestContext): Promise<void> {
        await ctx.friends().unblock(ctx.me.id, ctx.otherId());
        ctx.ok();
    }
}

defineRequest({ method: 'DELETE', path: '/me/blocks/:id', handler: UnblockPlayer });
