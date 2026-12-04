import { defineSocketRequest } from '@server/requests/SocketRequest';
import type { ISocketRequest, SocketContext } from '@server/requests/SocketRequest';
import { identify } from '@server/helper/Identify';
import { str } from '@server/helper/Validate';

/** Join a friend's room by its code (`{t:'join', v, code, token?}`). */
export class JoinRoom implements ISocketRequest {
    /** Know who's playing first, so the match can count for them; then join. */
    async onRequest({ conn, msg, services }: SocketContext): Promise<void> {
        if (!services.catalog.modeOn('online')) {
            conn.send({ t: 'error', msg: 'Online play is switched off right now' });
            return;
        }
        await identify(conn, services.store, msg.token);
        const code = str(msg.code).toUpperCase().trim();
        services.matches.join(conn, str(msg.v), code);
    }
}

defineSocketRequest({ name: 'join', handler: JoinRoom });
