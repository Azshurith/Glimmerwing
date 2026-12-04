import { defineSocketRequest } from '@server/requests/SocketRequest';
import type { ISocketRequest, SocketContext } from '@server/requests/SocketRequest';

/** The player's cursor and pick on fairy select (`{t:'sel', i, done, id}`); the match checks the pick. */
export class SelectFairy implements ISocketRequest {
    /** Pass it to the match. */
    onRequest({ conn, msg }: SocketContext): void {
        conn.match?.select(conn.seat, Number(msg.i) | 0, !!msg.done, typeof msg.id === 'string' ? msg.id : '');
    }
}

defineSocketRequest({ name: 'sel', handler: SelectFairy });
