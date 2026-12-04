import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Turn down someone who asked to join the guild (officers and the leader). */
export class GuildDeclineRequest implements IRequest {
    /** POST /api/me/guild/requests/:id/decline */
    async onRequest(ctx: RequestContext): Promise<void> {
        await ctx.guilds().answer(ctx.me.id, ctx.otherId(), false);
        ctx.ok();
    }
}

defineRequest({ method: 'POST', path: '/me/guild/requests/:id/decline', handler: GuildDeclineRequest });
