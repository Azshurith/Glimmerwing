import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { chatChannel } from '@server/helper/ChatChannel';

/** An open chat channel's messages newer than `after`, oldest first. */
export class GetChat implements IRequest {
    /** GET /api/chat/:channel */
    async onRequest(ctx: RequestContext): Promise<void> {
        const s = ctx.db();
        const channel = await chatChannel(s, ctx.param('channel'));
        ctx.json(await s.chat(channel, ctx.after(), ctx.limit(50, 100)));
    }
}

defineRequest({ method: 'GET', path: '/chat/:channel', handler: GetChat, auth: false });
