import { defineSocketRequest } from '@server/requests/SocketRequest';
import { randomBytes } from 'node:crypto';
import { whereOf } from '@server/controller/LiveController';
import { hashToken, playerForToken } from '@server/helper/Auth';
import { HttpError } from '@server/helper/HttpError';
import { guestMade } from '@server/helper/RateLimit';
import { guestName } from '@server/helper/Validate';
import type { ISocketRequest, PlayerRef, SocketContext } from '@server/interfaces';

/**
 * Logging in over the game's WebSocket (`{t:'login', id, token?, where, resume?}`), the first thing a game does once
 * the player leaves the title screen: the token names the player, or a new guest is made for a game without one
 * (or whose token is unknown). From then on the connection is the player's session: every request on it is theirs
 * (requests/system/RunRequest.ts), news reaches them on it, and they're online while it stays open. It answers
 * `{t:'res', id, status, data: {token?, me}}`, `token` only for a new guest. A game coming back after its
 * connection dropped logs in again with `resume`, which never makes a guest.
 */
export class Login implements ISocketRequest {
    /** Find (or make) the player, keep them on the connection, and send what the game needs. */
    async onRequest({ conn, msg, services }: SocketContext): Promise<void> {
        const id = msg.id;
        try {
            const store = services.store;
            if (!store) throw new HttpError(503, 'No database');
            let p: PlayerRef | null = await playerForToken(store, msg.token);
            let token = typeof msg.token === 'string' ? msg.token : '';
            let made = false;
            if (!p) {
                if (msg.resume) throw new HttpError(401, 'Unknown player');
                guestMade(conn.ip);
                token = randomBytes(32).toString('base64url');
                p = await store.createPlayer(hashToken(token), guestName());
                made = true;
            }
            conn.token = token;
            conn.asker = p;
            if (!conn.live) {
                conn.player = p;
                services.live.open(conn, whereOf(msg.where));
            }
            const me = await store.about(p);
            conn.send({ t: 'res', id, status: 200, data: made ? { token, me } : { me } });
        } catch (e) {
            const status = e instanceof HttpError ? e.status : 500;
            if (!(e instanceof HttpError)) console.error('Login error:', e);
            conn.send({ t: 'res', id, status, data: { error: e instanceof HttpError ? e.message : 'Server error' } });
        }
    }
}

defineSocketRequest({ name: 'login', handler: Login });
