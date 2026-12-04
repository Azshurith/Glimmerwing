import { defineRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { chatChannel } from '@server/helper/ChatChannel';
import { CHAT_MAX, cleanChat } from '@server/helper/ChatFilter';
import { HttpError } from '@server/helper/HttpError';
import { chatPace } from '@server/helper/RateLimit';
import type { IRequest } from '@server/interfaces';

/** Post to an open chat channel: cleaned and masked, and no faster than the pace allows; it reaches every open game at once. */
export class PostChat implements IRequest {
    /** POST /api/chat/:channel */
    async onRequest(ctx: RequestContext): Promise<void> {
        const s = ctx.db(),
            p = ctx.me;
        const channel = chatChannel(s, ctx.param('channel'));
        const text = cleanChat(ctx.body.body);
        if (!text) throw new HttpError(400, `Say something (up to ${CHAT_MAX} characters)`);
        chatPace(p.id);
        const message = await s.addChat(p, channel, text);
        ctx.json(message, 201);
        // Everyone in the game sees it at once.
        ctx.services.live.broadcast({ t: 'chat', channel: ctx.param('channel'), message });
    }
}

defineRequest({ method: 'POST', path: '/chat/:channel', handler: PostChat });
