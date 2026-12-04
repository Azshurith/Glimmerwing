import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Make a guild, which the player leads. */
export class GuildCreate implements IRequest {
    /** POST /api/me/guild */
    async onRequest(ctx: RequestContext): Promise<void> {
        ctx.json(await ctx.guilds().create(ctx.me.id, ctx.body), 201);
    }
}

defineRequest({ method: 'POST', path: '/me/guild', handler: GuildCreate });
