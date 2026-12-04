import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** Whether the API is up, and which database it keeps saves in. */
export class Health implements IRequest {
    /** GET /api/health */
    onRequest(ctx: RequestContext): void {
        ctx.json({ ok: true, db: ctx.services.store?.kind ?? null });
    }
}

defineRequest({ method: 'GET', path: '/health', handler: Health, auth: false });
