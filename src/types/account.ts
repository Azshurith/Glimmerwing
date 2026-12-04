import type { FairyStats } from './characters';
import type { MatchOutcome, Progress, Settings } from './progress';

/** A copy of something saved for a player, stamped with the browser's clock (ms) when it was saved. */
export interface Saved<T> {
    data: T;
    savedAt: number;
}

/** Mute and both volumes, as the sound saves them. */
export interface AudioPrefs {
    muted: boolean;
    volume: number;
    music: number;
    /** The fairies' voices (missing in settings saved before they spoke). */
    voice?: number;
}

/** Everything a player sets in Settings that follows their account: the game's settings and the sound's. */
export interface SyncedSettings {
    settings: Settings;
    audio: AudioPrefs;
}

/** What logging in over the socket answers: the player's record, and a new guest's token. */
export interface LoginAnswer {
    token?: string;
    me: MeResponse;
}

/** The player: their name, progress and settings the server keeps, Endless rank and look. */
export interface MeResponse {
    id: number;
    name: string;
    progress: Saved<Progress> | null;
    settings: Saved<SyncedSettings> | null;
    /** Where the player's best Endless run ranks, if they have one. */
    endless: EndlessRank | null;
    /** What they wear in chat. */
    look: PlayerLook;
}

/** What the server has switched off (GET /api/catalog): fairies, maps and game modes that can't be picked. */
export interface CatalogResponse {
    disabledCharacters: string[];
    disabledMaps: string[];
    /** Mode codes ('cpu', 'versus', 'endless', 'online'); a server from before modes could be switched off has none. */
    disabledModes?: string[];
    /** The art the database holds, by fairy and map code (a server from before art was kept has none). */
    art?: CatalogArt;
    /** The fairies', maps' and modes' texts (and the fairies' stats) as the database has them, by code. */
    fairies?: Record<string, CatalogFairy>;
    maps?: Record<string, CatalogMap>;
    modes?: Record<string, CatalogMode>;
}

/** A fairy as the database has her: her names and words, and her stats. */
export interface CatalogFairy {
    name: string;
    blurb: string;
    chargeName: string;
    bombName: string;
    guardianName: string;
    extraName: string;
    /** Her own words for her shot and bomb ('' for the style's usual description). */
    shotText: string;
    bombText: string;
    stats: FairyStats;
}

/** A map (a stage) as the database has it. */
export interface CatalogMap {
    name: string;
    blurb: string;
}

/** A game mode as the database has it: its name and a line under it. */
export interface CatalogMode {
    name: string;
    description: string;
}

/**
 * The art kept in the database: each fairy's spritesheet and each map's monster sheet. The pictures themselves
 * are at /api/art/characters/<code>.png and /api/art/monsters/<code>.png, `?v=` the version given here.
 */
export interface CatalogArt {
    characters: Record<string, CharacterArt>;
    maps: Record<string, MapArt>;
}

/** A fairy's spritesheet: its version (when its row last changed, ms) and how its cells are laid out. */
export interface CharacterArt {
    v: number;
    atlas: SpriteAtlas;
}

/** A spritesheet's layout: everything of a SpriteSet but the picture. */
export interface SpriteAtlas {
    cw: number;
    ch: number;
    bodyX: number;
    bodyY: number;
    scale: number;
    anims: Record<string, { row: number; count: number; fps: number }>;
}

/** A map's monster sheet: its version, its cell size and overlay row, and the monsters on it. */
export interface MapArt {
    v: number;
    cell: number;
    overlay: number;
    monsters: MonsterArt[];
}

/** What a monster plays in a formation: a plain critter, the big one, the shelled one or the corkscrewing one. */
export type MonsterRole = 'plain' | 'big' | 'shelled' | 'spinner';

/** One monster on a map's sheet: its kind (code), name, role and row. */
export interface MonsterArt {
    code: string;
    name: string;
    role: MonsterRole;
    row: number;
}

/** Where a player's best Endless run stands among everyone's. */
export interface EndlessRank {
    rank: number;
    players: number;
    best: number;
}

/** One line of the Endless leaderboard: a player's best run. */
export interface LeaderEntry {
    playerId: number;
    name: string;
    seconds: number;
    guardians: number;
    fairy: string;
    map: string;
    at: string;
}

/** One line of the trophy ranking: a player's place, name, look and trophies. */
export interface RankEntry {
    rank: number;
    playerId: number;
    name: string;
    /** Their avatar: the id of the fairy whose face they show. */
    avatar: string;
    trophies: number;
}

/** The trophy ranking (GET /api/me/ranking): the top of it, where the asking player stands, and how many there are. */
export interface RankingResponse {
    top: RankEntry[];
    me: RankEntry | null;
    players: number;
}

/** One game in a player's match history (GET /api/me/history): a match, or an Endless run (mode 'endless'). */
export interface HistoryEntry {
    mode: string;
    map: string;
    /** The player's fairy, and the rival's (null for an Endless run). */
    fairy: string;
    rivalFairy: string | null;
    roundsWon: number;
    roundsLost: number;
    won: boolean;
    bestChain: number;
    trophyDelta: number;
    /** How long it lasted (an Endless run: the time survived), and the guardians an Endless run weathered. */
    seconds: number;
    guardians: number;
    at: string;
    /** Its replay's share code, if it has one, and when that was recorded (by the recording browser's clock). */
    replay: string | null;
    recorded: number | null;
}

/** What the server made of a finished game it checked: the progress that counts now, and what the game earned. */
export interface ResultResponse {
    progress: Progress;
    outcome: MatchOutcome;
    trophyDelta: number;
    /** Fairies unlocked (ids) and stages opened (map names). */
    unlocked: string[];
    newStages: string[];
    endlessNew: boolean;
    /** The replay's share code, and an Endless run's rank. */
    code: string;
    rank: EndlessRank | null;
}

/** What a player wears in chat and on their plate: a fairy's face, the frame round it, and their bubble. */
export interface PlayerLook {
    avatar: string;
    frame: string;
    bubble: string;
}

/** A chat message as the API hands it out, with what its writer wears. */
export interface ChatMessage {
    /** Rising with every message, so a browser asks only for what's newer than the last it has. */
    id: number;
    channel: string;
    playerId: number;
    name: string;
    body: string;
    at: string;
    look: PlayerLook;
}
