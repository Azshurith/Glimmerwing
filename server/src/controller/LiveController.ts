// The games' live connections (src/net/live.ts): each player's open ones, to send them news at once, and their
// presence (PresenceController.ts), which their friends and guildmates hear about the moment it changes.
import { liveAt, liveGone, watchPresence } from './PresenceController';
import type { Connection } from '@server/network/Connection';
import type { FriendsStore } from '@server/repository/FriendsStore';
import type { Store } from '@server/repository/Store';
import type { FriendStatus } from '@/types';

/** Where a live connection says its player is (anything else counts as the menus). */
export function whereOf(w: unknown): FriendStatus {
    return w === 'lobby' || w === 'match' ? w : 'online';
}

/** Live connections and the news sent down them. */
export class LiveController {
    /** Each player's live connections. */
    private lives = new Map<number, Set<Connection>>();

    constructor(store: Store | null, friends: FriendsStore | null) {
        // Someone came, went or moved: their friends and guildmates see it at once (and when they were last here).
        watchPresence((id, status) => {
            void (async () => {
                if (status === 'offline') await store?.touch(id);
                const ids = (await friends?.watchers(id)) ?? [];
                this.notify(ids, { t: 'presence', id, status, seen: new Date().toISOString() });
            })().catch((e: unknown) => console.warn('Presence news failed:', e));
        });
    }

    /** How many players have a live connection (for /health). */
    get count(): number {
        return this.lives.size;
    }

    /** A connection said whose game it is: keep it to send them news, and they're online while it's open. */
    open(c: Connection, where: FriendStatus): void {
        if (c.closed || !c.player || c.live) return;
        const id = c.player.id;
        c.live = true;
        let mine = this.lives.get(id);
        if (!mine) this.lives.set(id, (mine = new Set()));
        mine.add(c);
        liveAt(id, c, where);
    }

    /** The player has moved (the menus, the lobby, a match). */
    move(c: Connection, where: FriendStatus): void {
        if (c.live && c.player) liveAt(c.player.id, c, where);
    }

    /** A connection closed: forget it (with none left the player is offline). */
    close(c: Connection): void {
        if (!c.live || !c.player) return;
        const mine = this.lives.get(c.player.id);
        mine?.delete(c);
        if (!mine?.size) this.lives.delete(c.player.id);
        liveGone(c.player.id, c);
    }

    /** Send news to every live connection (a World chat message). */
    broadcast(msg: object): void {
        for (const mine of this.lives.values()) for (const c of mine) c.send(msg);
    }

    /** Send news to every live connection of the players `ids`. */
    notify(ids: Iterable<number>, msg: object): void {
        for (const id of new Set(ids)) for (const c of this.lives.get(id) ?? []) c.send(msg);
    }
}
