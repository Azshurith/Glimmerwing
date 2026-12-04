import { defineSocketRequest } from '@server/requests/SocketRequest';
import type { ISocketRequest, SocketContext } from '@server/requests/SocketRequest';

/** A ping, answered at once so the game can time the round trip (`{t:'ping', at}`). */
export class Ping implements ISocketRequest {
    /** Answer it. */
    onRequest({ conn, msg }: SocketContext): void {
        conn.send({ t: 'pong', at: msg.at });
    }
}

defineSocketRequest({ name: 'ping', handler: Ping });
