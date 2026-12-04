// An HTTP request's handler and registration (requests/Request.ts).
import type { RequestContext } from '@server/requests/RequestContext';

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
    /** Whether it's also served over plain HTTP under /api (only what a browser fetches by URL, such as pictures). */
    http?: boolean;
}

/** What a request brings, whichever way it came: its JSON body, path parameters, query and the asker's address. */
export interface RequestInput {
    body: unknown;
    params: Record<string, string>;
    query: Record<string, unknown>;
    ip: string;
}

/** How a request is answered: with JSON, or (over HTTP only) a file. */
export interface RequestAnswer {
    json(status: number, data: unknown): void;
    file?(type: string, data: Buffer, headers: Record<string, string>): void;
}

/** A request's registration: its meta and its handler's class. */
export interface RequestRegistration extends RequestMeta {
    handler: new () => IRequest;
}

/** The request a method and path name, and the path's parameters. */
export interface RequestMatch {
    registration: RequestRegistration;
    params: Record<string, string>;
}
