import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';

/** What's switched off (fairies, maps, modes) and the art's layouts and versions. */
export class GetCatalog implements IRequest {
    /** GET /api/catalog */
    onRequest(ctx: RequestContext): void {
        ctx.json(ctx.services.catalog.response());
    }
}

defineRequest({ method: 'GET', path: '/catalog', handler: GetCatalog, auth: false });
