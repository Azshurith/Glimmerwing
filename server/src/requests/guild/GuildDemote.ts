import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Make an officer a member again (the leader). */
export class GuildDemote implements IRequest {
    /** POST /api/me/guild/members/:id/demote */
    async onRequest(ctx: RequestContext): Promise<void> {
        await ctx.guilds().manage(ctx.me.id, ctx.otherId(), 'demote');
        ctx.ok();
    }
}

defineRequest({ method: 'POST', path: '/me/guild/members/:id/demote', handler: GuildDemote });
