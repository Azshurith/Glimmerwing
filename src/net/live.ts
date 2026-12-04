import { serverUrl } from './net';
import type { FriendStatus, LiveAnswer, LiveNews, LoginAnswer } from '@/types';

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
 * The game's own connection to the server, apart from any match, opened when the player logs in. Logging in over
 * it (`login`, with the token this browser keeps, or none for a new guest) makes it the player's session: every
 * request after goes over it (`req`, answered by `res` with the same id), news that can't wait comes down it (a
 * friend request, a friend coming online, a chat or private message), and friends see the player online while it's
 * open and offline the moment it closes. It reconnects by itself, logging in again as the same player.
 */
export class LiveLink {
    private ws: WebSocket | null = null;
    private open = false;
    private retry = 1000;
    private timer = 0;
    /** The logged-in player's token and where they are (null until logged in). */
    private session: { token: string; where: FriendStatus } | null = null;
    private seq = 0;
    private waiting = new Map<number, Waiting>();
    /** What to do with news. */
    onNews: ((m: LiveNews) => void) | null = null;

    /** Whether the server is listening right now. */
    get connected(): boolean {
        return this.open;
    }

    /**
     * Log in with `token` (null for a new guest), the player being `where`: resolves with the player's record (and
     * a new guest's token), after which the connection is their session.
     */
    async login(token: string | null, where: FriendStatus): Promise<LoginAnswer> {
        if (this.session && this.session.token !== token) {
            // Another account: the server knows this connection as the old one, so start afresh.
            this.session = null;
            this.ws?.close();
        }
        const got = await this.send<LoginAnswer>({ t: 'login', token: token ?? undefined, where });
        this.session = { token: got.token ?? token ?? '', where };
        return got;
    }

    /** The player has moved: say so (it's said again on logging back in). */
    move(where: FriendStatus): void {
        if (!this.session) return;
        this.session.where = where;
        if (this.open) this.ws?.send(JSON.stringify({ t: 'where', where }));
    }

    /**
     * Ask the server: `method` on `path` (with its query), with an optional body, as the logged-in player. Resolves
     * with the answer's data; rejects with an ApiError on a refusal, or a TypeError when the server can't be reached
     * or doesn't answer.
     */
    request<T>(method: string, path: string, body?: unknown): Promise<T> {
        // The session's token goes along too, so a request that overtakes logging back in is still the player's.
        return this.send<T>({ t: 'req', method, path, body, token: this.session?.token });
    }

    /** Send `msg` with a new id and wait for its answer. */
    private send<T>(msg: object): Promise<T> {
        this.ensure();
        return new Promise<T>((resolve, reject) => {
            const id = ++this.seq;
            const text = JSON.stringify({ ...msg, id });
            const timer = window.setTimeout(
                () => this.settle(id, new TypeError("The game server didn't answer")),
                ANSWER_WAIT,
            );
            this.waiting.set(id, { msg: text, sent: false, resolve: d => resolve(d as T), reject, timer });
            if (this.open) this.flush();
        });
    }

    /** Connect now, unless already connected or waiting to try again. */
    private ensure(): void {
        if (!this.ws && !this.timer) this.connect();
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
            // Back as the same player, before anything else goes out.
            if (this.session) ws.send(JSON.stringify({ t: 'login', id: 0, resume: true, ...this.session }));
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
        if (!this.session && !this.waiting.size) return;
        clearTimeout(this.timer);
        this.timer = window.setTimeout(() => this.connect(), this.retry);
        this.retry = Math.min(RETRY_MAX, this.retry * 2);
    }
}

/** The game's one connection to the server. */
export const link = new LiveLink();
