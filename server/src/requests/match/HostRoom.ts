import { defineSocketRequest } from '@server/requests/SocketRequest';
import type { ISocketRequest, SocketContext } from '@server/requests/SocketRequest';
import { identify } from '@server/helper/Identify';
import { str } from '@server/helper/Validate';

/** Open a friend room, whose code the player passes on (`{t:'host', v, token?}`). */
export class HostRoom implements ISocketRequest {
    /** Know who's playing first, so the match can count for them; then open the room. */
    async onRequest({ conn, msg, services }: SocketContext): Promise<void> {
        if (!services.catalog.modeOn('online')) {
            conn.send({ t: 'error', msg: 'Online play is switched off right now' });
            return;
        }
        await identify(conn, services.store, msg.token);
        services.matches.host(conn, str(msg.v));
    }
}

defineSocketRequest({ name: 'host', handler: HostRoom });
