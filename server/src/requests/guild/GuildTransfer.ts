import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Hand the guild's lead to a member (the leader). */
export class GuildTransfer implements IRequest {
    /** POST /api/me/guild/members/:id/transfer */
    async onRequest(ctx: RequestContext): Promise<void> {
        await ctx.guilds().manage(ctx.me.id, ctx.otherId(), 'transfer');
        ctx.ok();
    }
}

defineRequest({ method: 'POST', path: '/me/guild/members/:id/transfer', handler: GuildTransfer });
