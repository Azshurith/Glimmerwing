import { defineRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { CHAT_MAX, cleanChat } from '@server/helper/ChatFilter';
import { HttpError } from '@server/helper/HttpError';
import { chatPace } from '@server/helper/RateLimit';
import type { IRequest } from '@server/interfaces';

/** Post to the guild chat; it reaches every member's open game at once. */
export class GuildPostChat implements IRequest {
    /** POST /api/me/guild/chat */
    async onRequest(ctx: RequestContext): Promise<void> {
        const channel = ctx.db().channelId('guild');
        if (channel == null) throw new HttpError(404, 'Guild chat is switched off');
        const p = ctx.me;
        const text = cleanChat(ctx.body.body);
        if (!text) throw new HttpError(400, `Say something (up to ${CHAT_MAX} characters)`);
        chatPace(p.id);
        const message = await ctx.guilds().post(p.id, channel, text);
        ctx.json(message, 201);
        // The guild sees it at once.
        ctx.notify(await ctx.guilds().memberIds(p.id), { t: 'chat', channel: 'guild', message });
    }
}

defineRequest({ method: 'POST', path: '/me/guild/chat', handler: GuildPostChat });
