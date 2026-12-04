import { serverUrl } from './net';
import type { FriendStatus, LiveAnswer, LiveNews } from '@/types';

/** The longest wait between tries to reconnect (ms). */
const RETRY_MAX = 30_000;
/** How long a request waits for its answer before giving up (ms). */
const ANSWER_WAIT = 20_000;

/** A refusal from the server: its status (as HTTP's) and why. */
export class ApiError extends Error {
    constructor(
        readonly status: number,
        message: string,
    ) {
        super(message);
    }
}

/** A request waiting for its answer: the message, whether it went out, and how to settle it. */
interface Waiting {
    msg: string;
    sent: boolean;
    resolve: (data: unknown) => void;
    reject: (e: Error) => void;
    timer: number;
}

/**
 * The game's own connection to the server while it runs, apart from any match. Every request the game makes goes
 * over it (`req`, answered by `res` with the same id), and it hears news that can't wait (a friend request, a
 * friend coming online, a chat or private message). Once the player has an account it also tells the server who's
 * playing and where they are, so friends see them online at once and offline the moment the game closes. It
 * reconnects by itself.
 */
export class LiveLink {
    private ws: WebSocket | null = null;
    private open = false;
    private retry = 1000;
    private timer = 0;
    /** Where the player is (null until the game goes live), and the token the server was told. */
    private where: FriendStatus | null = null;
    private told: string | null = null;
    private seq = 0;
    private waiting = new Map<number, Waiting>();
    /** The player's token, once there's an account. */
    token: () => string | null = () => null;
    /** What to do with news. */
    onNews: ((m: LiveNews) => void) | null = null;

    /** Whether the server is listening right now. */
    get connected(): boolean {
        return this.open;
    }

    /** Go live, the player being `where`. */
    start(where: FriendStatus): void {
        this.where = where;
        this.tellLive();
        this.ensure();
    }

    /** The player has moved: say so (it's said again on reconnecting). */
    move(where: FriendStatus): void {
        this.where = where;
        if (this.open && this.told) this.ws?.send(JSON.stringify({ t: 'where', where }));
    }

    /**
     * Ask the server: `method` on `path` (with its query), with an optional body and the player's token. Resolves
     * with the answer's data; rejects with an ApiError on a refusal, or a TypeError when the server can't be reached
     * or doesn't answer.
     */
    request<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
        this.ensure();
        return new Promise<T>((resolve, reject) => {
            const id = ++this.seq;
            const msg = JSON.stringify({ t: 'req', id, method, path, body, token });
            const timer = window.setTimeout(
                () => this.settle(id, new TypeError("The game server didn't answer")),
                ANSWER_WAIT,
            );
            this.waiting.set(id, { msg, sent: false, resolve: d => resolve(d as T), reject, timer });
            if (this.open) this.flush();
        });
    }

    /** Connect now, unless already connected or waiting to try again. */
    private ensure(): void {
        if (!this.ws && !this.timer) this.connect();
    }

    /** Tell the server whose game this is and where they are, once there's a token (again if it's changed). */
    private tellLive(): void {
        const token = this.token();
        if (!this.open || this.where === null || !token || token === this.told) return;
        if (this.told) {
            // Another account: the server knows this connection as the old one, so start afresh.
            this.ws?.close();
            return;
        }
        this.told = token;
        this.ws?.send(JSON.stringify({ t: 'live', token, where: this.where }));
    }

    /** Send every request still waiting to go out. */
    private flush(): void {
        for (const w of this.waiting.values())
            if (!w.sent) {
                w.sent = true;
                this.ws?.send(w.msg);
            }
    }

    /** Settle request `id` with its data, or an error. */
    private settle(id: number, result: Error | { data: unknown }): void {
        const w = this.waiting.get(id);
        if (!w) return;
        this.waiting.delete(id);
        clearTimeout(w.timer);
        if (result instanceof Error) w.reject(result);
        else w.resolve(result.data);
    }

    /** Open the connection, or try again later if the server can't be reached. */
    private connect(): void {
        this.timer = 0;
        let ws: WebSocket;
        try {
            ws = new WebSocket(serverUrl());
        } catch {
            this.fail(false);
            return;
        }
        this.ws = ws;
        let opened = false;
        ws.onopen = () => {
            opened = true;
            this.open = true;
            this.retry = 1000;
            this.told = null;
            this.tellLive();
            this.flush();
        };
        ws.onmessage = e => {
            let m: LiveNews | LiveAnswer;
            try {
                m = JSON.parse(String(e.data)) as LiveNews | LiveAnswer;
            } catch {
                return;
            }
            if (!m || typeof m !== 'object') return;
            if (m.t === 'res') {
                const data = (m.data ?? {}) as { error?: string };
                this.settle(m.id, m.status >= 400 ? new ApiError(m.status, data.error ?? 'Refused') : { data: m.data });
            } else this.onNews?.(m);
        };
        ws.onclose = () => {
            if (this.ws !== ws) return;
            this.ws = null;
            this.open = false;
            this.told = null;
            this.fail(opened);
        };
    }

    /**
     * The connection is gone (or never came): requests that went out can't be answered now, and those still waiting
     * give up too if the server couldn't be reached at all. Then try again later while there's reason to.
     */
    private fail(hadOpened: boolean): void {
        for (const [id, w] of this.waiting)
            if (w.sent || !hadOpened) this.settle(id, new TypeError("Couldn't reach the game server"));
        if (this.where === null && !this.waiting.size) return;
        clearTimeout(this.timer);
        this.timer = window.setTimeout(() => this.connect(), this.retry);
        this.retry = Math.min(RETRY_MAX, this.retry * 2);
    }
}

/** The game's one connection to the server. */
export const link = new LiveLink();
