import { defineRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import type { IRequest } from '@server/interfaces';

/** Claim today's guild gift of stardust. */
export class GuildClaimGift implements IRequest {
    /** POST /api/me/guild/gift */
    async onRequest(ctx: RequestContext): Promise<void> {
        ctx.json(await ctx.guilds().claimGift(ctx.me.id));
    }
}

defineRequest({ method: 'POST', path: '/me/guild/gift', handler: GuildClaimGift });
