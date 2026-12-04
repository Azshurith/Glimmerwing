import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** The player: their name, the progress and settings the server keeps, their Endless rank and look. */
export class GetMe implements IRequest {
    /** GET /api/me */
    async onRequest(ctx: RequestContext): Promise<void> {
        const s = ctx.db(),
            p = ctx.me;
        const [progress, settings, endless, look] = await Promise.all([
            s.getProgress(p.id),
            s.getSettings(p.id),
            s.endlessRank(p.id),
            s.lookOf(p.id),
        ]);
        ctx.json({ ...p, progress, settings, endless, look });
    }
}

defineRequest({ method: 'GET', path: '/me', handler: GetMe });
