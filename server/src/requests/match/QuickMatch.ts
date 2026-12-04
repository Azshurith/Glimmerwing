import { defineSocketRequest } from '@server/requests/SocketRequest';
import type { ISocketRequest, SocketContext } from '@server/requests/SocketRequest';
import { identify } from '@server/helper/Identify';
import { str } from '@server/helper/Validate';

/** Queue for a quick match with anyone on the same version (`{t:'quick', v, token?}`). */
export class QuickMatch implements ISocketRequest {
    /** Know who's playing first, so the match can count for them; then queue. */
    async onRequest({ conn, msg, services }: SocketContext): Promise<void> {
        if (!services.catalog.modeOn('online')) {
            conn.send({ t: 'error', msg: 'Online play is switched off right now' });
            return;
        }
        await identify(conn, services.store, msg.token);
        services.matches.quick(conn, str(msg.v));
    }
}

defineSocketRequest({ name: 'quick', handler: QuickMatch });
