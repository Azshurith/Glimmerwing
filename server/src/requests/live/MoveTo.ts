import { defineSocketRequest } from '@server/requests/SocketRequest';
import type { ISocketRequest, SocketContext } from '@server/requests/SocketRequest';
import { whereOf } from '@server/controller/LiveController';

/** The player has moved: the menus, the lobby or a match (`{t:'where', where}`). */
export class MoveTo implements ISocketRequest {
    /** Note it; friends hear if it changes what they see. */
    onRequest({ conn, msg, services }: SocketContext): void {
        services.live.move(conn, whereOf(msg.where));
    }
}

defineSocketRequest({ name: 'where', handler: MoveTo });
