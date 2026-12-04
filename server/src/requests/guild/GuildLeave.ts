import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Leave the guild (a leader hands it on; one alone disbands it). */
export class GuildLeave implements IRequest {
    /** POST /api/me/guild/leave */
    async onRequest(ctx: RequestContext): Promise<void> {
        await ctx.guilds().leave(ctx.me.id);
        ctx.ok();
    }
}

defineRequest({ method: 'POST', path: '/me/guild/leave', handler: GuildLeave });
