import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Make a member an officer (the leader). */
export class GuildPromote implements IRequest {
    /** POST /api/me/guild/members/:id/promote */
    async onRequest(ctx: RequestContext): Promise<void> {
        await ctx.guilds().manage(ctx.me.id, ctx.otherId(), 'promote');
        ctx.ok();
    }
}

defineRequest({ method: 'POST', path: '/me/guild/members/:id/promote', handler: GuildPromote });
