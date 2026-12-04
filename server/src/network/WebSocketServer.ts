// The WebSocket at /ws (RFC 6455, just what browsers need): it reads each connection's frames, and hands every
// message to the socket request registered under its `t` (requests/SocketRequest.ts). The online matches are
// controller/MatchController.ts; a game's live connection, controller/LiveController.ts.
//
// Client -> server                  Server -> client
//   {t:'quick', v, token?}            {t:'queued'}
//   {t:'host', v, token?}             {t:'hosted', code}
//   {t:'join', v, code, token?}       {t:'matched', seat, code}       seat 0 made the room / queued first
//   {t:'leave'}                       {t:'error', msg}
//   {t:'sel', i, done, id}            {t:'sel', i, done, id}          the rival's cursor on fairy select
//   {t:'in', c}  (packed controls)    {t:'round', n, seed, map, fairies, wins}
//   {t:'ping', at}                    {t:'f', n, k, fr}               steps k… of round n: [c0, c1] or null
//                                     {t:'end', n, steps, winner, wins}
//                                     {t:'result', wins, progress, trophyDelta, unlocked, newStages, code}
//                                     {t:'pong', at} {t:'peerLeft'}
//
// A game also keeps a connection of its own open from the moment the player logs in: logging in makes it the
// player's session, every request they make goes over it (each a class in requests/<area>/, named by its method
// and path), and news that can't wait comes down it:
//   {t:'login', id, token?, where, resume?}     {t:'res', id, status, data: {token?, me}}  (a new guest's token)
//   {t:'req', id, method, path, body?}           {t:'res', id, status, data}  the request's answer (data.error if
//                                                                              status is 400 or more)
//   {t:'where', where}                {t:'friends'}                   the friend list changed: fetch it again
//                                     {t:'presence', id, status, seen} a friend or guildmate came, went or moved
//                                     {t:'chat', channel, message}    a new message in World or guild chat
//                                     {t:'dm', from, message}         a friend sent a private message
import { createHash } from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { Connection, frame } from './Connection';
import { SocketRequestFactory } from '@server/requests/SocketRequest';
import type { Services } from '@server/interfaces';

/** The biggest message taken: a finished game's replay, the largest thing a game sends. */
const MAX_MSG = 5 * 1024 * 1024;

/** The WebSocket server. */
export class WebSocketServer {
    private clients = new Set<Connection>();
    private timer: NodeJS.Timeout;

    constructor(
        server: Server,
        private services: Services,
    ) {
        server.on('upgrade', (req: IncomingMessage, socket: Duplex) => this.upgrade(req, socket));
        this.timer = setInterval(() => this.reap(), 20000);
    }

    /** How many are connected to play, and with a live connection (for /health). */
    get counts() {
        let playing = 0;
        for (const c of this.clients) if (!c.live) playing++;
        return { players: playing, live: this.services.live.count, ...this.services.matches.counts };
    }

    /** Stop the clock. */
    stop(): void {
        clearInterval(this.timer);
    }

    /** A browser asking for a WebSocket. */
    private upgrade(req: IncomingMessage, socket: Duplex): void {
        const key = req.headers['sec-websocket-key'];
        if (!req.url?.startsWith('/ws') || typeof key !== 'string') {
            socket.destroy();
            return;
        }
        const accept = createHash('sha1')
            .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
            .digest('base64');
        socket.write(
            'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
                `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
        );
        (socket as Duplex & { setNoDelay?: (b: boolean) => void }).setNoDelay?.(true);
        const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '')
            .split(',')[0]
            .trim();
        const c = new Connection(socket, ip);
        this.clients.add(c);
        socket.on('data', (d: Buffer) => this.onData(c, d));
        socket.on('close', () => this.drop(c));
        socket.on('error', () => this.drop(c));
    }

    /** Frames arriving from a browser. */
    private onData(c: Connection, data: Buffer): void {
        c.buf = Buffer.concat([c.buf, data]);
        for (;;) {
            const b = c.buf;
            if (b.length < 2) return;
            const fin = b[0] & 0x80,
                op = b[0] & 0x0f,
                masked = b[1] & 0x80;
            let len = b[1] & 0x7f,
                off = 2;
            if (len === 126) {
                if (b.length < 4) return;
                len = b.readUInt16BE(2);
                off = 4;
            } else if (len === 127) {
                if (b.length < 10) return;
                len = Number(b.readBigUInt64BE(2));
                off = 10;
            }
            if (len > MAX_MSG) {
                this.drop(c);
                return;
            }
            const need = off + (masked ? 4 : 0) + len;
            if (b.length < need) return;
            let payload = b.subarray(off + (masked ? 4 : 0), need);
            if (masked) {
                const m = b.subarray(off, off + 4);
                payload = Buffer.from(payload);
                for (let i = 0; i < payload.length; i++) payload[i] ^= m[i & 3];
            }
            c.buf = b.subarray(need);
            if (op === 8) {
                this.drop(c); // close
                return;
            }
            if (op === 9) {
                c.socket.write(frame(10, payload)); // ping -> pong
                continue;
            }
            if (op === 10) {
                c.alive = true; // pong
                continue;
            }
            if (op === 1 || op === 0) {
                c.frag.push(payload);
                if (!fin) continue;
                const text = Buffer.concat(c.frag).toString('utf8');
                c.frag = [];
                let msg: unknown;
                try {
                    msg = JSON.parse(text);
                } catch {
                    continue;
                }
                if (msg && typeof msg === 'object') this.handle(c, msg as Record<string, unknown>);
            }
        }
    }

    /** A message from a browser: to the request registered for its `t` (others are ignored). */
    private handle(c: Connection, msg: Record<string, unknown>): void {
        const request = SocketRequestFactory.create(msg.t);
        if (!request) return;
        const failed = (e: unknown) => console.warn(`Socket request '${String(msg.t)}' failed:`, e);
        try {
            const done = request.onRequest({ conn: c, msg, services: this.services });
            if (done) done.catch(failed);
        } catch (e) {
            failed(e);
        }
    }

    /** A connection closed. */
    private drop(c: Connection): void {
        if (c.closed) return;
        c.closed = true;
        this.services.matches.leave(c);
        this.services.live.close(c);
        this.clients.delete(c);
        c.socket.destroy();
    }

    /** Keep connections alive through proxies, and reap dead ones. */
    private reap(): void {
        for (const c of this.clients) {
            if (!c.alive) {
                this.drop(c);
                continue;
            }
            c.alive = false;
            c.socket.write(frame(9, Buffer.alloc(0)));
        }
    }
}
