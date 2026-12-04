// What the repositories take and give back.

/** A player as the API hands them out. */
export interface PlayerRef {
    id: number;
    name: string;
}

/** A chat channel as the API hands it out: its code and its types_channels id. */
export interface ChannelRef {
    code: string;
    id: number;
}

/** A saved document and when it was saved (ms). */
export interface SavedDoc<T> {
    data: T;
    savedAt: number;
}

/** A finished match to keep in the history. */
export interface MatchInput {
    mode: string;
    map: string;
    fairy: string;
    rivalFairy: string;
    roundsWon: number;
    roundsLost: number;
    won: boolean;
    bestChain: number;
    trophyDelta: number;
    seconds: number;
    /** The players_replays id of its replay. */
    replayId?: string | null;
}

/** A finished Endless run. */
export interface EndlessInput {
    seconds: number;
    guardians: number;
    fairy: string;
    map: string;
    bestChain: number;
    /** The players_replays id of its replay. */
    replayId?: string | null;
}

/** A replay to keep. */
export interface ReplayInput {
    mode: string;
    map: string;
    version: string;
    seconds: number;
    recorded: number | null;
    data: unknown;
}

/** A shared replay as GET /api/replays/<code> answers. */
export interface SharedReplay {
    code: string;
    mode: string;
    map: string;
    version: string;
    seconds: number;
    name: string;
    at: string;
    data: unknown;
}

/** How a player stands with another: a request they sent, friends, or someone they blocked. */
export type FriendStanding = 'pending' | 'accepted' | 'blocked';

/** A line of the trophy ranking as the query builder gives it. */
export interface RankRaw {
    playerId: number | string;
    name: string;
    avatar: string | null;
    trophies: number | string;
}
