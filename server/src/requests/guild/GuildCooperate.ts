import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Spend crests on cooperations: EXP into the guild's focus skill. */
export class GuildCooperate implements IRequest {
    /** POST /api/me/guild/cooperate */
    async onRequest(ctx: RequestContext): Promise<void> {
        ctx.json(await ctx.guilds().cooperate(ctx.me.id, ctx.body.times));
    }
}

defineRequest({ method: 'POST', path: '/me/guild/cooperate', handler: GuildCooperate });
