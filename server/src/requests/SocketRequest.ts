// A message a game sends over its WebSocket (network/WebSocketServer.ts): one class per message, in
// requests/<area>/, registered with `defineSocketRequest` under the message's `t`; register.ts imports them all.
import type { Connection } from '@server/network/Connection';
import type { Services } from '@server/Server';

/** One message being handled: whose connection it came on, the message itself and the server's parts. */
export interface SocketContext {
    conn: Connection;
    msg: Record<string, unknown>;
    services: Services;
}

/** A socket message's handler. */
export interface ISocketRequest {
    /** Handle the message (anything in it is checked as it's used). */
    onRequest(ctx: SocketContext): void | Promise<void>;
}

/** A socket message's registration: its `t` and its handler's class. */
export interface SocketRequestRegistration {
    name: string;
    handler: new () => ISocketRequest;
}

/** Every socket message by its `t`. */
export class SocketRequestFactory {
    static readonly REQUESTS = new Map<string, SocketRequestRegistration>();

    /** Add a message; the same `t` twice is a mistake. */
    static register(r: SocketRequestRegistration): void {
        if (SocketRequestFactory.REQUESTS.has(r.name)) throw new Error(`Duplicate socket request: ${r.name}`);
        SocketRequestFactory.REQUESTS.set(r.name, r);
    }

    /** A handler for message `t`, or null for one nobody handles. */
    static create(t: unknown): ISocketRequest | null {
        const r = typeof t === 'string' ? SocketRequestFactory.REQUESTS.get(t) : undefined;
        return r ? new r.handler() : null;
    }
}

/** Register a socket message (call it at the bottom of the request's own file). */
export function defineSocketRequest(r: SocketRequestRegistration): SocketRequestRegistration {
    SocketRequestFactory.register(r);
    return r;
}
