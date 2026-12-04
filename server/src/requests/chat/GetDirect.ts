import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { HttpError } from '@server/helper/HttpError';

/** The private messages between the player and a friend, newer than `after`. */
export class GetDirect implements IRequest {
    /** GET /api/me/direct/:id */
    async onRequest(ctx: RequestContext): Promise<void> {
        const channel = await ctx.db().channelId('direct');
        if (channel == null) throw new HttpError(404, 'Private messages are switched off');
        const id = ctx.me.id,
            them = ctx.otherId(),
            f = ctx.friends();
        if (!(await f.areFriends(id, them))) throw new HttpError(403, 'You can only message friends');
        ctx.json(await f.direct(id, them, channel, ctx.after(), ctx.limit(50, 100)));
    }
}

defineRequest({ method: 'GET', path: '/me/direct/:id', handler: GetDirect });
