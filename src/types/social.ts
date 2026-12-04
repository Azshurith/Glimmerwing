// Friends: what the API hands out about them, and their presence.

/** Where a friend is: in the menus, in the lobby, in a match, or away. */
export type FriendStatus = 'online' | 'lobby' | 'match' | 'offline';

/** Someone the player deals with on the friends screen: their id (their friend code), name, avatar and level. */
export interface FriendPerson {
    id: number;
    name: string;
    avatar: string;
    level: number;
    trophies: number;
}

/** A friend: who they are, where they are (and when they were last seen), starred, and whether a gift went today. */
export interface FriendEntry extends FriendPerson {
    status: FriendStatus;
    seen: string;
    favorite: boolean;
    giftSent: boolean;
}

/** A friend request, in or out, and when it was sent. */
export interface FriendRequest extends FriendPerson {
    at: string;
}

/**
 * The player's friends (GET /api/me/friends): their own friend code, their friends, the requests sent to them and
 * by them, who they've blocked, how many friends they may have, and their stardust (what gifts come to).
 */
export interface FriendsResponse {
    code: number;
    friends: FriendEntry[];
    incoming: FriendRequest[];
    outgoing: FriendRequest[];
    blocked: FriendPerson[];
    max: number;
    stardust: number;
}

/** What sending a request did: sent it, or (they'd asked first) made them friends at once. */
export interface FriendAddResponse {
    result: 'sent' | 'friends';
    name: string;
}

/**
 * News the server sends a game over its live connection: the friend list changed (fetch it again), a friend or
 * guildmate came, went or moved, or a friend sent a private message.
 */
export type LiveNews =
    { t: 'friends' } | { t: 'presence'; id: number; status: FriendStatus; seen: string } | { t: 'dm'; from: number };
