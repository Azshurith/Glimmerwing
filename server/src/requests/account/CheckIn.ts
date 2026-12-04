import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { checkIn } from '@server/controller/PresenceController';

/** Where the player is (the menus, the lobby, a match), from a game without a live connection; every ~25 s. */
export class CheckIn implements IRequest {
    /** POST /api/me/presence */
    onRequest(ctx: RequestContext): void {
        const w = ctx.body.where;
        checkIn(ctx.me.id, w === 'lobby' || w === 'match' ? w : 'online');
        ctx.ok();
    }
}

defineRequest({ method: 'POST', path: '/me/presence', handler: CheckIn });
