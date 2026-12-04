import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { HttpError } from '@server/helper/HttpError';
import { int } from '@server/helper/Validate';

/** Keep the player's settings: the newer of the server's copy and this one wins. */
export class SaveSettings implements IRequest {
    /** PUT /api/me/settings */
    async onRequest(ctx: RequestContext): Promise<void> {
        const b = ctx.body;
        if (!b.data || typeof b.data !== 'object') throw new HttpError(400, 'Bad settings');
        ctx.json(await ctx.db().putSettings(ctx.me.id, b.data, int(b.savedAt, 0, 8.64e15)));
    }
}

defineRequest({ method: 'PUT', path: '/me/settings', handler: SaveSettings, body: 'settings' });
