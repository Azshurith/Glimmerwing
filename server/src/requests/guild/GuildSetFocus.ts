import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Choose the skill members cooperate on (the leader and officers). */
export class GuildSetFocus implements IRequest {
    /** PUT /api/me/guild/focus */
    async onRequest(ctx: RequestContext): Promise<void> {
        await ctx.guilds().setFocus(ctx.me.id, ctx.body.skill);
        ctx.ok();
    }
}

defineRequest({ method: 'PUT', path: '/me/guild/focus', handler: GuildSetFocus });
