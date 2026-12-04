import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { int, str } from '@server/helper/Validate';

/** A page of the guild list: searched, filtered (all, open, room) and sorted (rank, war, level). */
export class GuildList implements IRequest {
    /** GET /api/guilds */
    async onRequest(ctx: RequestContext): Promise<void> {
        ctx.json(
            await ctx
                .guilds()
                .list(
                    str(ctx.query('q')).slice(0, 24),
                    str(ctx.query('filter')),
                    str(ctx.query('sort')),
                    int(ctx.query('page'), 1, 1000, 1),
                    int(ctx.query('per'), 1, 20, 10),
                ),
        );
    }
}

defineRequest({ method: 'GET', path: '/guilds', handler: GuildList, auth: false });
