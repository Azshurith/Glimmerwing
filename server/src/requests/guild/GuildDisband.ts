import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Disband the guild (the leader). */
export class GuildDisband implements IRequest {
    /** POST /api/me/guild/disband */
    async onRequest(ctx: RequestContext): Promise<void> {
        await ctx.guilds().disband(ctx.me.id);
        ctx.ok();
    }
}

defineRequest({ method: 'POST', path: '/me/guild/disband', handler: GuildDisband });
