import { defineSocketRequest } from '@server/requests/SocketRequest';
import type { ISocketRequest, SocketContext } from '@server/requests/SocketRequest';

/** The player's latest controls, packed (`{t:'in', c}`); the match steps with them. */
export class SendControls implements ISocketRequest {
    /** Pass them to the match. */
    onRequest({ conn, msg }: SocketContext): void {
        conn.match?.input(conn.seat, msg.c);
    }
}

defineSocketRequest({ name: 'in', handler: SendControls });
