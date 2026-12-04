import { defineSocketRequest } from '@server/requests/SocketRequest';
import type { ISocketRequest, SocketContext } from '@server/requests/SocketRequest';

/** Leave the queue, a room or a match; a match in play is forfeited (`{t:'leave'}`). */
export class LeaveMatch implements ISocketRequest {
    /** Leave whatever the connection is in. */
    onRequest({ conn, services }: SocketContext): void {
        services.matches.leave(conn);
    }
}

defineSocketRequest({ name: 'leave', handler: LeaveMatch });
