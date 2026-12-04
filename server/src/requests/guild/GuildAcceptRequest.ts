import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Let someone who asked into the guild (officers and the leader). */
export class GuildAcceptRequest implements IRequest {
    /** POST /api/me/guild/requests/:id/accept */
    async onRequest(ctx: RequestContext): Promise<void> {
        await ctx.guilds().answer(ctx.me.id, ctx.otherId(), true);
        ctx.ok();
    }
}

defineRequest({ method: 'POST', path: '/me/guild/requests/:id/accept', handler: GuildAcceptRequest });
