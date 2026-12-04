import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** The player's guild in full (or null), and the guilds they've asked to join. */
export class GetMyGuild implements IRequest {
    /** GET /api/me/guild */
    async onRequest(ctx: RequestContext): Promise<void> {
        ctx.json(await ctx.guilds().me(ctx.me.id));
    }
}

defineRequest({ method: 'GET', path: '/me/guild', handler: GetMyGuild });
