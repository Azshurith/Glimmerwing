import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { freshProgress } from '@/game/rewards';
import type { Progress } from '@/types';

/** Start the player's progress again from nothing. */
export class ResetProgress implements IRequest {
    /** POST /api/me/reset */
    async onRequest(ctx: RequestContext): Promise<void> {
        const s = ctx.db(),
            p = ctx.me;
        const progress: Progress = freshProgress();
        await ctx.services.turns.run(p.id, () => s.setProgress(p.id, progress));
        ctx.json({ progress });
    }
}

defineRequest({ method: 'POST', path: '/me/reset', handler: ResetProgress });
