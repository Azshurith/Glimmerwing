// Where players are right now. A game that can reach the server keeps a live connection open to the relay (see
// relay.ts, `{t:'live'}`) and says there where the player is (in the menus, in the lobby or in a match): they're
// that while it stays open and offline the moment it closes. A game that only reaches the API checks in now and
// then instead (POST /api/me/presence), and is away once it hasn't for a while. Kept in memory only. Whenever a
// player's status changes, `watchPresence`'s listener hears of it, so their friends can be told at once.
import type { FriendStatus } from '@/types';

/** How long a check-in over the API counts for (ms); such games send one about every 25 s, and at once on a move. */
const FRESH = 70_000;

/** The latest API check-in of each player who's sent one. */
const seen = new Map<number, { where: FriendStatus; at: number }>();

/** Each player's live connections (any key the relay likes) and where each says they are. */
const live = new Map<number, Map<object, FriendStatus>>();

/** Told when a player's status changes. */
let listener: ((id: number, status: FriendStatus) => void) | null = null;

/** How busy each status is: a player with two windows open shows the busier one. */
const RANK: Record<FriendStatus, number> = { offline: 0, online: 1, lobby: 2, match: 3 };

/** Hear of every change of status. */
export function watchPresence(fn: (id: number, status: FriendStatus) => void): void {
    listener = fn;
}

/** Run `change`, and tell the listener if it moved the player's status. */
function noting(id: number, change: () => void): void {
    const was = statusOf(id);
    change();
    const now = statusOf(id);
    if (now !== was) listener?.(id, now);
}

/** Note where a player is now (an API check-in). */
export function checkIn(id: number, where: FriendStatus): void {
    noting(id, () => seen.set(id, { where, at: Date.now() }));
    // Forget whoever has gone quiet now and then, so the map doesn't grow without end.
    if (seen.size > 5000) for (const [k, v] of seen) if (Date.now() - v.at > FRESH) seen.delete(k);
}

/** A live connection `key` of player `id` opened, or says they've moved to `where`. */
export function liveAt(id: number, key: object, where: FriendStatus): void {
    noting(id, () => {
        let mine = live.get(id);
        if (!mine) live.set(id, (mine = new Map()));
        mine.set(key, where);
    });
}

/** A live connection closed: with none left, the player is offline at once. */
export function liveGone(id: number, key: object): void {
    noting(id, () => {
        const mine = live.get(id);
        mine?.delete(key);
        if (mine?.size) return;
        live.delete(id);
        seen.delete(id);
    });
}

/** Whether a player has a live connection open. */
export function isLive(id: number): boolean {
    return live.has(id);
}

/** Where a player is: as their live connections say, else their last check-in while it's fresh; away otherwise. */
export function statusOf(id: number): FriendStatus {
    const mine = live.get(id);
    if (mine) {
        let best: FriendStatus = 'online';
        for (const w of mine.values()) if (RANK[w] > RANK[best]) best = w;
        return best;
    }
    const s = seen.get(id);
    return s && Date.now() - s.at < FRESH ? s.where : 'offline';
}
