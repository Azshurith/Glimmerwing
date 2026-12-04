import { defineRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { CHAT_MAX, cleanChat } from '@server/helper/ChatFilter';
import { HttpError } from '@server/helper/HttpError';
import { chatPace } from '@server/helper/RateLimit';
import type { IRequest } from '@server/interfaces';

/** Send a friend a private message; it reaches their open game at once. */
export class SendDirect implements IRequest {
    /** POST /api/me/direct/:id */
    async onRequest(ctx: RequestContext): Promise<void> {
        const channel = ctx.db().channelId('direct');
        if (channel == null) throw new HttpError(404, 'Private messages are switched off');
        const p = ctx.me;
        const text = cleanChat(ctx.body.body);
        if (!text) throw new HttpError(400, `Say something (up to ${CHAT_MAX} characters)`);
        chatPace(p.id);
        const them = ctx.otherId();
        const message = await ctx.friends().send(p.id, them, channel, text);
        ctx.json(message, 201);
        ctx.notify([them], { t: 'dm', from: p.id, message });
    }
}

defineRequest({ method: 'POST', path: '/me/direct/:id', handler: SendDirect });
