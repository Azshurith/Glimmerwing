import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Join an open guild at once, or ask a closed one. */
export class GuildJoin implements IRequest {
    /** POST /api/me/guild/join/:id */
    async onRequest(ctx: RequestContext): Promise<void> {
        ctx.json(await ctx.guilds().join(ctx.me.id, ctx.otherId()));
    }
}

defineRequest({ method: 'POST', path: '/me/guild/join/:id', handler: GuildJoin });
