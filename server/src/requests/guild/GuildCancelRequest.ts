import { defineRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import type { IRequest } from '@server/interfaces';

/** Take back a request to join a guild. */
export class GuildCancelRequest implements IRequest {
    /** DELETE /api/me/guild/requests/:id */
    async onRequest(ctx: RequestContext): Promise<void> {
        await ctx.guilds().cancel(ctx.me.id, ctx.otherId());
        ctx.ok();
    }
}

defineRequest({ method: 'DELETE', path: '/me/guild/requests/:id', handler: GuildCancelRequest });
