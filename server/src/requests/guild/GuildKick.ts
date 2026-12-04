import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Remove a member from the guild. */
export class GuildKick implements IRequest {
    /** POST /api/me/guild/members/:id/kick */
    async onRequest(ctx: RequestContext): Promise<void> {
        await ctx.guilds().manage(ctx.me.id, ctx.otherId(), 'kick');
        ctx.ok();
    }
}

defineRequest({ method: 'POST', path: '/me/guild/members/:id/kick', handler: GuildKick });
