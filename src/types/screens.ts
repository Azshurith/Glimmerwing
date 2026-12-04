import type { EndlessRank, LeaderEntry } from './account';
import type { MatchStats } from './replay';
import type { Fairy } from './characters';
import type { GuildBanner } from './guild';

/** One group of a screen's key hints along its foot: the keys (each drawn as a gold-edged keycap), then what they do. */
export type KeyHint = [string[], string];

/** A roster medallion's place on screen; also the tap target. */
export interface SelectCard {
    fairy: Fairy;
    locked: boolean;
    x: number;
    y: number;
    w: number;
    h: number;
}

/** One player's side panel. */
export interface SelectSide {
    fairy: Fairy;
    locked: boolean;
    done: boolean;
    /** Corner badge: 1P, 2P, YOU, CPU, RIVAL. */
    tag: string;
    color: string;
    /** The CPU picks at random when the match starts, so its panel spins a roulette. */
    cpu?: boolean;
}

/** Everything the select screen needs to draw a frame. */
export interface SelectView {
    cards: SelectCard[];
    sides: [SelectSide, SelectSide];
    cursors: { index: number; color: string; tag: string; done: boolean }[];
    heading: string;
    /** Whole seconds left to choose, or null for no timer. */
    timer: number | null;
    hints: string[];
    /** The keys along the foot (a touchscreen's TAP and BACK, or the keyboard's). */
    keys: KeyHint[];
    /** A solo run (Endless): no rival's panel, and the emblem names the mode with this line under it. */
    solo?: { title: string; line: string };
}

/** Everything the title screen needs to draw a frame. */
export interface TitleView {
    /** Highlighted menu item. */
    index: number;
    touch: boolean;
    unlocked: number;
    total: number;
    wins: number;
    bestChain: number;
}

/** Where the lobby's keyboard cursor is: on the mode picker, or along the bar of screens at the bottom. */
export type LobbyFocus = 'mode' | 'nav' | 'stage';

/** One mode on the lobby's mode picker. */
export interface LobbyMode {
    action: TitleAction;
    label: string;
    sub: string;
    color: string;
    /** Can't be started (coming soon, or switched off on the server), and the word on its ribbon. */
    off: boolean;
    ribbon: string;
}

/** A friend in the lobby's panel: name, avatar, and where they are in words and colour. */
export interface LobbyFriend {
    name: string;
    avatar: string;
    status: string;
    statusColor: string;
}

/** What the lobby (the main menu) shows. */
export interface LobbyView {
    touch: boolean;
    /** The player: name, avatar (a fairy's id) and frame, wins, trophies, and whether the server is reached. */
    name: string;
    fairy: string;
    frame: string;
    wins: number;
    trophies: number;
    online: boolean;
    /** Stages open on the trophy road, of all of them; and the next one, with the trophies toward it. */
    stages: [number, number];
    next: { map: string; name: string; have: number; need: number } | null;
    /** Every mode, whether the mode picker is open, the mode with its cursor, and where the lobby's cursor is. */
    modes: LobbyMode[];
    picking: boolean;
    pick: number;
    /** Whether the trophy road is open, how far up it's scrolled (design units), and the best trophies ever. */
    roadOpen: boolean;
    roadScroll: number;
    best: number;
    focus: LobbyFocus;
    nav: number;
    /** The stage shown on the island: its number on the trophy road, and which of the open ones it is. */
    stageNo: number;
    stageAt: number;
    /** The stage behind it all (a map id), and its name. */
    map: string;
    mapName: string;
    /** The latest World chat lines for the ticker, and whether the chat panel is open. */
    chat: { name: string; body: string }[];
    chatOpen: boolean;
    /** On a phone, how far the friends drawer has slid in (0 shut, 1 open). */
    friendsSlide: number;
    /** The friends the panel lists (online first), how many are online of how many, and requests waiting. */
    friends: LobbyFriend[];
    friendsOnline: number;
    friendsTotal: number;
    requests: number;
}

/** What the Characters screen shows: the fairy in view, which fairies are still locked, and the input device. */
export interface RosterView {
    index: number;
    locked: boolean[];
    touch: boolean;
    /** On a phone, whether the demo's pop-up is open (opened with the PREVIEW button). */
    demoOpen: boolean;
    /** What the live demo of the fairy in view is showing right now (see game/preview.ts). */
    caption: string;
}

/** What the Profile screen shows: this browser's record. */
export interface ProfileView {
    touch: boolean;
    wins: number;
    bestChain: number;
    fevers: number;
    flawless: number;
    locked: boolean[];
    trophies: number;
    bestTrophies: number;
    /** The longest Endless run, in seconds. */
    endlessBest: number;
    /** The player's name (a guest's, until sign-in exists). */
    name: string;
    /** The player's avatar fairy (an id into the fairies), for their portrait. */
    fairy: string;
    /** Whether saves are reaching the game server (else they stay in this browser). */
    synced: boolean;
    /** Where the player's best Endless run ranks among everyone's, if known. */
    rank: EndlessRank | null;
    /** The best Endless runs of all, best first, and which of them is the player's (by account id). */
    leaders: LeaderEntry[];
    me: number | null;
    /** Which tab is showing, and the match history: its rows, cursor, first row in view and a line in their place. */
    tab: ProfileTab;
    history: HistoryRow[];
    index: number;
    start: number;
    message: string;
}

/** Which half of the Profile screen is showing: the record and unlocks, or the match history. */
export type ProfileTab = 'record' | 'history';

/** Which board the Ranking screen shows: everyone, the player's friends, their guild, or this season. */
export type RankingTab = 'global' | 'friends' | 'guild' | 'season';

/**
 * A line of the Ranking screen: a place, who holds it (name; avatar, a fairy's id), trophies, and if it's you. A
 * guild's line shows its banner in place of a face, with its tag and how many members it has.
 */
export interface RankRow {
    rank: number;
    name: string;
    avatar: string;
    trophies: number;
    me: boolean;
    banner?: GuildBanner;
    tag?: string;
    members?: number;
}

/** What the Ranking screen draws. */
export interface RankingView {
    touch: boolean;
    tab: RankingTab;
    /** The podium's three (fewer while fewer are ranked), then the rest of the list and the first of them in view. */
    podium: RankRow[];
    list: RankRow[];
    start: number;
    /** The player's own line, pinned at the foot (rank 0 while they aren't ranked). */
    me: RankRow;
    /** How many players are ranked (0 until the ranking has come). */
    players: number;
    /** A line shown in the list's place while it's loading, empty, or the board doesn't exist yet. */
    message: string;
    /** What the list's names are: players, or guilds on the guild board. */
    unit: 'player' | 'guild';
}

/** Which page of the Friends board is showing: the list, adding someone, requests to answer, or who's blocked. */
export type FriendsPage = 'list' | 'add' | 'requests' | 'blocked';

/** A line on the Friends board: who, their level, where they are (or what the line is: a request, a block). */
export interface FriendLine {
    id: number;
    name: string;
    avatar: string;
    level: number;
    /** What's said about them, and its colour: Online, In Match, Offline (2h ago), Sent 3m ago… */
    status: string;
    statusColor: string;
    favorite: boolean;
    giftSent: boolean;
}

/** What the Friends board draws. */
export interface FriendsView {
    page: FriendsPage;
    /** The lines of the page showing (filtered and sorted), the first in view, and the keyboard's cursor. */
    lines: FriendLine[];
    start: number;
    cursor: number;
    /** The ⋯ menu, when open: whose line it's on (an index into `lines`), its items and the one lit. */
    menu: { line: number; items: string[]; index: number } | null;
    /** How many friends of how many, and how many requests are waiting. */
    count: number;
    max: number;
    requests: number;
    /** How the list is sorted, and what's typed in the search or add box. */
    sort: string;
    text: string;
    /** A line of news (a request sent, a gift gone…), and whether it's good news. */
    note: string;
    noteGood: boolean;
    /** The player's own friend code and stardust (null and 0 with no server). */
    code: number | null;
    stardust: number;
    /** A line or two in the list's place (loading, no server, nobody here yet). */
    message: string;
    /** Whether the page's own input lies over the text box (then the box is drawn empty under it). */
    live: boolean;
}

/** One game in Profile's match history. */
export interface HistoryRow {
    /** The mode, on a coloured tag: VS CPU, 2 PLAYERS, ONLINE or ENDLESS. */
    tag: string;
    color: string;
    /** Who flew (e.g. "Stella vs Clove"). */
    title: string;
    /** The result on the right: WIN 2-1, LOSS 1-2, or an Endless run's time. */
    result: string;
    resultColor: string;
    /** The map, the length and the trophies won or lost. */
    detail: string;
    /** When it was played. */
    when: string;
    /** The map it was played on (an id), for its picture. */
    map: string;
    /** Kept only in this browser (not yet saved to the server). */
    local: boolean;
}

/** The match details screen's tabs: the result, the players' numbers side by side, and graphs over time. */
export type MatchTab = 'overview' | 'scoreboard' | 'graphs';

/** What the match details screen shows: one game from the history, in full, with its replay to watch. */
export interface MatchInfoView {
    touch: boolean;
    tab: MatchTab;
    /** Which graph is showing (see GRAPHS in match-screen.ts). */
    graph: number;
    /**
     * The match's numbers from its replay, the player's side first (null until worked out, or without a replay),
     * and a line in their place meanwhile.
     */
    stats: MatchStats | null;
    statsNote: string;
    /** The two sides' fairy names and what to call them (YOU and RIVAL, CPU or THE STORM). */
    names: [string, string];
    labels: [string, string];
    tag: string;
    color: string;
    /** VICTORY, DEFEAT or RUN OVER, and the line under it (when it was played). */
    banner: string;
    won: boolean;
    when: string;
    /** The player's fairy and the rival's (null in Endless), by id. */
    fairy: string;
    rival: string | null;
    /** The rounds (e.g. "2 - 1"), or an Endless run's time, and the line under it. */
    score: string;
    scoreLabel: string;
    /** The overview's numbers, as tiles. */
    tiles: [label: string, value: string][];
    /** Whether there's a replay to watch, its share link (empty without one) and a short note. */
    hasReplay: boolean;
    link: string;
    note: string;
    /** The player's card beside it in landscape: their name, where progress is kept and the Endless top three. */
    card: PlayerCard;
}

/** The player's card on Profile and the match details: their name, where progress is kept and the Endless top three. */
export interface PlayerCard {
    name: string;
    /** The player's avatar fairy (an id into the fairies), for their portrait. */
    fairy: string;
    synced: boolean;
    leaders: LeaderEntry[];
    me: number | null;
}

/** What a title-screen choice or a mode-menu card does when it's picked. */
export type TitleAction =
    | 'google'
    | 'guest'
    | 'play'
    | 'characters'
    | 'profile'
    | 'guild'
    | 'maps'
    | 'story'
    | 'endless'
    | 'cpu'
    | 'versus'
    | 'online'
    | 'settings'
    | 'guide';

/** What the Maps screen shows: the map in view, which are locked, your trophies and the demo's caption. */
export interface MapsView {
    index: number;
    locked: boolean[];
    trophies: number;
    touch: boolean;
    /** What the live demo is showing: the formation now flying (see game/map-preview.ts). */
    caption: string;
}

/** What the map select screen shows: the chosen card (0 is Random, then each map in order). */
export interface MapSelectView {
    index: number;
    touch: boolean;
    /** The player's trophies, shown in the heading. */
    trophies: number;
    /** Per map (in MAPS order), whether its stage is still locked. */
    locked: boolean[];
}
