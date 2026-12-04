// Online matches: the quick-match queue, friend rooms by code, pairing two players, and the matches the server
// runs (src/server/online.ts), stepped 60 times a second on the clock. It counts each finished match for both
// players (their progress, history and the replay).
import type { CatalogController } from './CatalogController';
import type { TurnsController } from './TurnsController';
import type { Connection } from '@server/network/Connection';
import type { Store } from '@server/repository/Store';
import { OnlineMatch } from '@/server/online';
import type { OnlineHooks, Seat } from '@/server/online';

/** An unanswered friend room expires after 10 minutes. */
const ROOM_TTL = 10 * 60 * 1000;
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O
const STEP_MS = 1000 / 60;

/** Matchmaking and the matches being played. */
export class MatchController {
    /** The quick-match queue: one waiting player per game version. */
    private queue = new Map<string, Connection>();
    /** Friend rooms waiting for a second player. */
    private rooms = new Map<string, { host: Connection; v: string; at: number }>();
    private matches = new Set<OnlineMatch>();
    private timers: NodeJS.Timeout[] = [];
    private hooks: OnlineHooks;

    constructor(store: Store | null, turns: TurnsController, catalog: CatalogController) {
        this.hooks = {
            loadProgress: async id => (await store?.getProgress(id))?.data ?? null,
            saveResult: async (id, r) => {
                if (!store) return null;
                return turns.run(id, async () => {
                    await store.setProgress(id, r.progress);
                    const [won, lost] = r.outcome.wins;
                    const saved = await store.addReplay(id, {
                        mode: 'online',
                        map: r.map,
                        version: r.replay.sim,
                        seconds: r.seconds,
                        recorded: r.replay.at,
                        data: r.replay,
                    });
                    await store.addMatch(id, {
                        mode: 'online',
                        map: r.map,
                        fairy: r.fairies[0],
                        rivalFairy: r.fairies[1],
                        roundsWon: won,
                        roundsLost: lost,
                        won: won > lost,
                        bestChain: r.outcome.bestChain,
                        trophyDelta: r.trophyDelta,
                        seconds: r.seconds,
                        replayId: saved.id,
                    });
                    return saved.code;
                });
            },
            fairyOn: id => catalog.fairyOn(id),
            mapOn: id => catalog.mapOn(id),
        };
        this.timers.push(setInterval(() => this.expireRooms(), 20000));
        this.timers.push(this.ticker());
    }

    /** How many are waiting and hosting (for /health). */
    get counts() {
        return { waiting: this.queue.size, rooms: this.rooms.size, matches: this.matches.size };
    }

    /** Stop the clocks. */
    stop(): void {
        for (const t of this.timers) clearInterval(t);
    }

    /** Queue for a quick match with someone on the same version `v`, or be paired with whoever's waiting. */
    quick(c: Connection, v: string): void {
        if (c.closed) return;
        this.leave(c);
        const w = this.queue.get(v);
        if (w && w !== c && !w.closed) this.pair(w, c);
        else {
            this.queue.set(v, c);
            c.send({ t: 'queued' });
        }
    }

    /** Open a friend room for version `v`; the player is told its code. */
    host(c: Connection, v: string): void {
        if (c.closed) return;
        this.leave(c);
        const code = this.newCode();
        this.rooms.set(code, { host: c, v, at: Date.now() });
        c.send({ t: 'hosted', code });
    }

    /** Join the friend room `code` (on version `v`). */
    join(c: Connection, v: string, code: string): void {
        if (c.closed) return;
        const r = this.rooms.get(code);
        if (!r || r.host.closed) c.send({ t: 'error', msg: `No room called ${code || '(blank)'}` });
        else if (r.host === c) c.send({ t: 'error', msg: 'That is your own room' });
        else if (r.v !== v) c.send({ t: 'error', msg: 'Your rival is on a different version of the game' });
        else {
            this.leave(c);
            this.rooms.delete(code);
            this.pair(r.host, c, code);
        }
    }

    /** Leave the queue, a room or a match (the rival is told; a match in play is forfeited). */
    leave(c: Connection): void {
        this.unlist(c);
        const m = c.match;
        if (m) {
            m.leave(c.seat);
            this.matches.delete(m);
            if (c.peer) {
                c.peer.peer = null;
                c.peer.match = null;
            }
        }
        c.match = null;
        c.peer = null;
    }

    /** A new friend-room code. */
    private newCode(): string {
        for (;;) {
            let s = '';
            for (let i = 0; i < 4; i++) s += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
            if (!this.rooms.has(s)) return s;
        }
    }

    /** Take a connection off the queue and out of any room it hosts. */
    private unlist(c: Connection): void {
        for (const [v, w] of this.queue) if (w === c) this.queue.delete(v);
        for (const [code, r] of this.rooms) if (r.host === c) this.rooms.delete(code);
    }

    /** Two players found each other: start a match the server runs. */
    private pair(a: Connection, b: Connection, code = ''): void {
        this.unlist(a);
        this.unlist(b);
        a.peer = b;
        b.peer = a;
        const seat = (c: Connection): Seat => ({ send: msg => c.send(msg), player: c.player ?? null });
        const match = new OnlineMatch([seat(a), seat(b)], this.hooks);
        this.matches.add(match);
        a.match = b.match = match;
        a.seat = 0;
        b.seat = 1;
        a.send({ t: 'matched', seat: 0, code, rival: b.player?.name ?? null });
        b.send({ t: 'matched', seat: 1, code, rival: a.player?.name ?? null });
    }

    /** Close rooms nobody has joined for a while. */
    private expireRooms(): void {
        const now = Date.now();
        for (const [code, r] of this.rooms)
            if (now - r.at > ROOM_TTL) {
                r.host.send({ t: 'error', msg: 'Room expired' });
                this.rooms.delete(code);
            }
    }

    /** Step every match 60 times a second, on the clock: missed steps are caught up (a few at most). */
    private ticker(): NodeJS.Timeout {
        let last = performance.now(),
            behind = 0;
        return setInterval(() => {
            const now = performance.now();
            behind = Math.min(behind + (now - last), STEP_MS * 6);
            last = now;
            while (behind >= STEP_MS) {
                behind -= STEP_MS;
                for (const m of this.matches) {
                    if (m.closed) this.matches.delete(m);
                    else m.tick();
                }
            }
        }, 4);
    }
}
