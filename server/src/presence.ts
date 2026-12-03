// Where players are right now, as their games tell the server every so often (POST /api/me/presence): in the
// menus, in the lobby or in a match. Kept in memory only; a player not heard from for a while is away.
import type { FriendStatus } from '@/types';

/** How long a check-in counts for (ms); games send one about every 25 s, and at once when they move. */
const FRESH = 70_000;

/** The latest check-in of each player who's sent one. */
const seen = new Map<number, { where: FriendStatus; at: number }>();

/** Note where a player is now. */
export function checkIn(id: number, where: FriendStatus): void {
    seen.set(id, { where, at: Date.now() });
    // Forget whoever has gone quiet now and then, so the map doesn't grow without end.
    if (seen.size > 5000) for (const [k, v] of seen) if (Date.now() - v.at > FRESH) seen.delete(k);
}

/** Where a player is: as they last said, while that's fresh; away otherwise. */
export function statusOf(id: number): FriendStatus {
    const s = seen.get(id);
    return s && Date.now() - s.at < FRESH ? s.where : 'offline';
}
