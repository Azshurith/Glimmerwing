import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** The guild ranking, by their members' trophies. */
export class GuildTop implements IRequest {
    /** GET /api/guilds/top */
    async onRequest(ctx: RequestContext): Promise<void> {
        ctx.json(await ctx.guilds().top(ctx.limit(100, 100)));
    }
}

defineRequest({ method: 'GET', path: '/guilds/top', handler: GuildTop, auth: false });
