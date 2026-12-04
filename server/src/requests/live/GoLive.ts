import { defineSocketRequest } from '@server/requests/SocketRequest';
import type { ISocketRequest, SocketContext } from '@server/requests/SocketRequest';
import { whereOf } from '@server/controller/LiveController';
import { identify } from '@server/helper/Identify';

/** A game opening its live connection (`{t:'live', token, where}`): it's online while it stays open. */
export class GoLive implements ISocketRequest {
    /** Learn whose it is, then keep it for news and presence. */
    async onRequest({ conn, msg, services }: SocketContext): Promise<void> {
        await identify(conn, services.store, msg.token);
        services.live.open(conn, whereOf(msg.where));
    }
}

defineSocketRequest({ name: 'live', handler: GoLive });
