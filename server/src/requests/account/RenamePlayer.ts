import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { playerName } from '@server/helper/Validate';

/** Change the player's name. */
export class RenamePlayer implements IRequest {
    /** PUT /api/me */
    async onRequest(ctx: RequestContext): Promise<void> {
        const p = ctx.me;
        const name = playerName(ctx.body.name);
        await ctx.db().rename(p.id, name);
        ctx.json({ id: p.id, name });
    }
}

defineRequest({ method: 'PUT', path: '/me', handler: RenamePlayer });
