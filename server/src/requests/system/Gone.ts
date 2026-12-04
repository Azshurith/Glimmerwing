import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import { HttpError } from '@server/helper/HttpError';

/** The old ways of sending progress and results: the server works them out itself now. */
export class Gone implements IRequest {
    /** Refuse, pointing at the way that's used now. */
    onRequest(): void {
        throw new HttpError(410, 'Send finished games to /api/results; the server works out progress');
    }
}

defineRequest({ method: 'PUT', path: '/me/progress', handler: Gone, auth: false, body: 'none' });
for (const path of ['/matches', '/endless', '/replays'])
    defineRequest({ method: 'POST', path, handler: Gone, auth: false, body: 'none' });
