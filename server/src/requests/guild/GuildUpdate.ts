import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Change the guild: its notice, motto, who may join, banner, name or tag (as the player's role allows). */
export class GuildUpdate implements IRequest {
    /** PUT /api/me/guild */
    async onRequest(ctx: RequestContext): Promise<void> {
        await ctx.guilds().update(ctx.me.id, ctx.body);
        ctx.ok();
    }
}

defineRequest({ method: 'PUT', path: '/me/guild', handler: GuildUpdate });
