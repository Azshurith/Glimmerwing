// An HTTP request the API answers: one class per request, in requests/<area>/, registered with `defineRequest`
// (its method, path, whether it needs a signed-in player and how big a body it takes). register.ts imports them
// all, in the order they're matched, and network/ApiRouter.ts turns the registrations into the /api routes.
import type { RequestContext } from './RequestContext';

/** The HTTP methods the API takes. */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

/** How big a JSON body a request takes: none, a small one, a player's settings or a finished game's replay. */
export type BodySize = 'none' | 'small' | 'settings' | 'replay';

/** A request's handler. */
export interface IRequest {
    /** Answer the request (through `ctx`); throw an `HttpError` to refuse it. */
    onRequest(ctx: RequestContext): void | Promise<void>;
}

/** What a request is: where it's found, who may ask and what it takes. */
export interface RequestMeta {
    method: HttpMethod;
    /** The path under /api (Express's syntax: `/me/friends/:id/accept`). */
    path: string;
    /** Whether the asker must be a known player (a bearer token). Defaults to true. */
    auth?: boolean;
    /** Defaults to 'small' for POST and PUT, 'none' otherwise. */
    body?: BodySize;
}

/** A request's registration: its meta and its handler's class. */
export interface RequestRegistration extends RequestMeta {
    handler: new () => IRequest;
}

/** Every request, in the order they were registered (the order they're matched in). */
export class RequestFactory {
    static readonly REQUESTS: RequestRegistration[] = [];
    private static readonly seen = new Set<string>();

    /** Add a request; the same method and path twice is a mistake. */
    static register(r: RequestRegistration): void {
        const key = `${r.method} ${r.path}`;
        if (RequestFactory.seen.has(key)) throw new Error(`Duplicate request registration: ${key}`);
        RequestFactory.seen.add(key);
        RequestFactory.REQUESTS.push(r);
    }
}

/** Register a request (call it at the bottom of the request's own file). */
export function defineRequest(r: RequestRegistration): RequestRegistration {
    RequestFactory.register(r);
    return r;
}
