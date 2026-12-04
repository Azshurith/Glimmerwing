import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { HttpError } from '@server/helper/HttpError';

/** A fairy's spritesheet or a map's monster sheet. Its URL carries the art's version, so a browser keeps it for good. */
export class GetArt implements IRequest {
    /** GET /api/art/:kind/:file */
    async onRequest(ctx: RequestContext): Promise<void> {
        const m = /^([a-z0-9_-]{1,16})\.png$/.exec(ctx.param('file'));
        const kind = ctx.param('kind');
        if (!m || (kind !== 'characters' && kind !== 'monsters')) throw new HttpError(404, 'No such picture');
        const s = ctx.db();
        const png = kind === 'characters' ? await s.characterSheet(m[1]) : await s.monsterSheet(m[1]);
        if (!png) throw new HttpError(404, 'No such picture');
        ctx.res.set({ 'content-type': 'image/png', 'cache-control': 'public, max-age=31536000, immutable' });
        ctx.res.send(png);
    }
}

defineRequest({ method: 'GET', path: '/art/:kind/:file', handler: GetArt, auth: false });
