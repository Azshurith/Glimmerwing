import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { HttpError } from '@server/helper/HttpError';
import { str } from '@server/helper/Validate';
import { BUBBLES, FRAMES } from '@/data/looks';
import { fairyOpen, freshProgress } from '@/game/rewards';
import type { PlayerLook, Progress } from '@/types';

/** Why a look can't be worn by a player with this progress (a fairy not unlocked, a style not reached), or null. */
function lookRefusal(p: Progress, look: PlayerLook): string | null {
    if (!fairyOpen(p, look.avatar)) return 'That fairy is locked';
    const frame = FRAMES.find(f => f.id === look.frame),
        bubble = BUBBLES.find(b => b.id === look.bubble);
    if (!frame || !bubble) return 'No such style';
    const best = p.bestTrophies ?? 0;
    if (best < frame.trophies || best < bubble.trophies) return 'Reach more trophies to wear that';
    return null;
}

/** Change what the player wears in chat: an avatar, a frame and a bubble, each open to them. */
export class SetLook implements IRequest {
    /** PUT /api/me/look */
    async onRequest(ctx: RequestContext): Promise<void> {
        const s = ctx.db(),
            p = ctx.me,
            b = ctx.body;
        const progress = (await s.getProgress(p.id))?.data ?? freshProgress();
        const look = { avatar: str(b.avatar), frame: str(b.frame), bubble: str(b.bubble) };
        const why = lookRefusal(progress, look);
        if (why) throw new HttpError(403, why);
        await s.setLook(p.id, look);
        ctx.json(look);
    }
}

defineRequest({ method: 'PUT', path: '/me/look', handler: SetLook });
