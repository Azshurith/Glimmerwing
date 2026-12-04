import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { chatChannel } from '@server/helper/ChatChannel';
import { CHAT_MAX, cleanChat } from '@server/helper/ChatFilter';
import { HttpError } from '@server/helper/HttpError';
import { chatPace } from '@server/helper/RateLimit';

/** Post to an open chat channel: cleaned and masked, and no faster than the pace allows. */
export class PostChat implements IRequest {
    /** POST /api/chat/:channel */
    async onRequest(ctx: RequestContext): Promise<void> {
        const s = ctx.db(),
            p = ctx.me;
        const channel = await chatChannel(s, ctx.param('channel'));
        const text = cleanChat(ctx.body.body);
        if (!text) throw new HttpError(400, `Say something (up to ${CHAT_MAX} characters)`);
        chatPace(p.id);
        ctx.json(await s.addChat(p, channel, text), 201);
    }
}

defineRequest({ method: 'POST', path: '/chat/:channel', handler: PostChat });
