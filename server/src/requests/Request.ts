// An HTTP request the API answers: one class per request, in requests/<area>/, registered with `defineRequest`
// (its method, path, whether it needs a signed-in player and how big a body it takes). register.ts imports them
// all, in the order they're matched, and network/ApiRouter.ts turns the registrations into the /api routes.
import type { RequestRegistration } from '@server/interfaces';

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
