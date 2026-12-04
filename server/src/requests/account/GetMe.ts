import { defineRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import type { IRequest } from '@server/interfaces';

/** The player: their name, the progress and settings the server keeps, their Endless rank and look. */
export class GetMe implements IRequest {
    /** GET /api/me */
    async onRequest(ctx: RequestContext): Promise<void> {
        ctx.json(await ctx.db().about(ctx.me));
    }
}

defineRequest({ method: 'GET', path: '/me', handler: GetMe });
