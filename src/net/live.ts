import { serverUrl } from './net';
import type { FriendStatus, LiveNews } from '@/types';

/** The longest wait between tries to reconnect (ms). */
const RETRY_MAX = 30_000;

/**
 * The game's own connection to the relay while it runs, apart from any match: it tells the server who's playing
 * and where they are (so friends see them online at once, and offline the moment the game closes), and hears news
 * that can't wait (a friend request, a friend coming online, a private message). It reconnects by itself.
 */
export class LiveLink {
    private ws: WebSocket | null = null;
    private open = false;
    private retry = 1000;
    private timer = 0;
    private where: FriendStatus = 'online';

    constructor(
        private token: () => string | null,
        private onNews: (m: LiveNews) => void,
    ) {}

    /** Whether the server is listening right now. */
    get connected(): boolean {
        return this.open;
    }

    /** Connect, the player being `where`. */
    start(where: FriendStatus): void {
        this.where = where;
        if (!this.ws && !this.timer) this.connect();
    }

    /** The player has moved: say so (it's said again on reconnecting). */
    move(where: FriendStatus): void {
        this.where = where;
        if (this.open) this.ws?.send(JSON.stringify({ t: 'where', where }));
    }

    /** Open the connection, or try again later if there's no account yet or the server can't be reached. */
    private connect(): void {
        this.timer = 0;
        const token = this.token();
        if (!token) {
            this.later();
            return;
        }
        let ws: WebSocket;
        try {
            ws = new WebSocket(serverUrl());
        } catch {
            this.later();
            return;
        }
        this.ws = ws;
        ws.onopen = () => {
            this.open = true;
            this.retry = 1000;
            ws.send(JSON.stringify({ t: 'live', token, where: this.where }));
        };
        ws.onmessage = e => {
            try {
                const m = JSON.parse(String(e.data)) as LiveNews;
                if (m && typeof m === 'object') this.onNews(m);
            } catch {
                /* not news */
            }
        };
        ws.onclose = () => {
            if (this.ws !== ws) return;
            this.ws = null;
            this.open = false;
            this.later();
        };
    }

    /** Try again in a while, waiting longer each time it fails. */
    private later(): void {
        clearTimeout(this.timer);
        this.timer = window.setTimeout(() => this.connect(), this.retry);
        this.retry = Math.min(RETRY_MAX, this.retry * 2);
    }
}
