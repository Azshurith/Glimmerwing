// A request the server answers: one class per request, in requests/<area>/, registered with `defineRequest` (its
// method and path, which name it, whether it needs a signed-in player and how big a body it takes). register.ts
// imports them all, in the order they're matched. The game asks them over its WebSocket (requests/system/
// RunRequest.ts); the few a browser fetches by URL (`http`) are also served under /api (network/ApiRouter.ts).
import type { RequestMatch, RequestRegistration } from '@server/interfaces';

/** A path's pattern (`/me/friends/:id/accept`) as a regular expression, with its parameters' names. */
function compile(path: string): { re: RegExp; names: string[] } {
    const names: string[] = [];
    const body = path
        .split('/')
        .map(part => {
            if (!part.startsWith(':')) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            names.push(part.slice(1));
            return '([^/]+)';
        })
        .join('/');
    return { re: new RegExp(`^${body}/?$`), names };
}

/** Every request, in the order they were registered (the order they're matched in). */
export class RequestFactory {
    static readonly REQUESTS: RequestRegistration[] = [];
    private static readonly seen = new Set<string>();
    private static readonly patterns = new Map<RequestRegistration, { re: RegExp; names: string[] }>();

    /** Add a request; the same method and path twice is a mistake. */
    static register(r: RequestRegistration): void {
        const key = `${r.method} ${r.path}`;
        if (RequestFactory.seen.has(key)) throw new Error(`Duplicate request registration: ${key}`);
        RequestFactory.seen.add(key);
        RequestFactory.REQUESTS.push(r);
        RequestFactory.patterns.set(r, compile(r.path));
    }

    /** The first request registered for `method` on `path` (no query), with its path parameters; or null. */
    static match(method: string, path: string): RequestMatch | null {
        for (const r of RequestFactory.REQUESTS) {
            if (r.method !== method) continue;
            const p = RequestFactory.patterns.get(r);
            const m = p?.re.exec(path);
            if (!p || !m) continue;
            const params: Record<string, string> = {};
            try {
                p.names.forEach((n, i) => (params[n] = decodeURIComponent(m[i + 1])));
            } catch {
                return null;
            }
            return { registration: r, params };
        }
        return null;
    }
}

/** Register a request (call it at the bottom of the request's own file). */
export function defineRequest(r: RequestRegistration): RequestRegistration {
    RequestFactory.register(r);
    return r;
}
