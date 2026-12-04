import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { HttpError } from '@server/helper/HttpError';

/** The guild chat's messages newer than `after`. */
export class GuildGetChat implements IRequest {
    /** GET /api/me/guild/chat */
    async onRequest(ctx: RequestContext): Promise<void> {
        const channel = await ctx.db().channelId('guild');
        if (channel == null) throw new HttpError(404, 'Guild chat is switched off');
        ctx.json(await ctx.guilds().chat(ctx.me.id, channel, ctx.after(), ctx.limit(50, 100)));
    }
}

defineRequest({ method: 'GET', path: '/me/guild/chat', handler: GuildGetChat });
