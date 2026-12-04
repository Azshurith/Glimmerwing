import { link } from './live';
import { serverUrl } from './net';

export { ApiError } from './live';

declare const __GW_SERVER__: string;

/**
 * Where the game server's few plain URLs live (the art's pictures): beside its WebSocket (`/ws` becomes `/api`).
 * A page opened from a file with no server named has none, and keeps its saves in the browser only.
 */
export function apiBase(): string | null {
    const named =
        new URLSearchParams(location.search).get('server') ??
        (typeof __GW_SERVER__ === 'string' && __GW_SERVER__ ? __GW_SERVER__ : null);
    if (!named && location.protocol !== 'http:' && location.protocol !== 'https:') return null;
    try {
        const u = new URL(serverUrl());
        u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
        u.pathname = u.pathname.replace(/\/ws\/?$/, '') + '/api';
        u.search = '';
        return u.toString().replace(/\/$/, '');
    } catch {
        return null;
    }
}

/**
 * Ask the game server: `method` on `path` (with its query), with an optional JSON body and the player's token. It
 * goes over the game's own WebSocket (`link`), never plain HTTP. Resolves with the answer; rejects with an ApiError
 * on a refusal, or a TypeError when the server can't be reached.
 */
export function apiCall<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
    return link.request<T>(method, path, body, token);
}
