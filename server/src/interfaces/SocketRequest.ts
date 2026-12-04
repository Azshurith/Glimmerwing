// A WebSocket message's handler and registration (requests/SocketRequest.ts).
import type { Services } from './Services';
import type { Connection } from '@server/network/Connection';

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
