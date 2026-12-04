import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** A guild's public face: it, its notice and its members. */
export class GuildDetail implements IRequest {
    /** GET /api/guilds/:id */
    async onRequest(ctx: RequestContext): Promise<void> {
        ctx.json(await ctx.guilds().detail(ctx.otherId()));
    }
}

defineRequest({ method: 'GET', path: '/guilds/:id', handler: GuildDetail, auth: false });
