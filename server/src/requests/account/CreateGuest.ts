import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { randomBytes } from 'node:crypto';
import { hashToken } from '@server/helper/Auth';
import { guestMade } from '@server/helper/RateLimit';
import { guestName, playerName } from '@server/helper/Validate';

/** Make a new guest: a random token the browser keeps, whose SHA-256 the database stores. */
export class CreateGuest implements IRequest {
    /** POST /api/guest */
    async onRequest(ctx: RequestContext): Promise<void> {
        const ip = String(ctx.req.headers['x-forwarded-for'] ?? ctx.req.socket.remoteAddress ?? '')
            .split(',')[0]
            .trim();
        const s = ctx.db();
        guestMade(ip);
        const name = ctx.body.name;
        const token = randomBytes(32).toString('base64url');
        const p = await s.createPlayer(hashToken(token), name ? playerName(name) : guestName());
        ctx.json({ ...p, token }, 201);
    }
}

defineRequest({ method: 'POST', path: '/guest', handler: CreateGuest, auth: false });
