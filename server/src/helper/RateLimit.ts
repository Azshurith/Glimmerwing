// How often a player (or an address) may do the things that cost the server: make guests, send finished games to
// be checked, and post to chat.
import { HttpError } from './HttpError';

const GUESTS_PER_HOUR = 30;
/** Finished games a player can send in an hour (each is played through again). */
const RESULTS_PER_HOUR = 240;
/** The least time between one player's messages (ms), and the most they may post a minute. */
const CHAT_GAP = 1500;
const CHAT_PER_MINUTE = 12;

/** Guests made per address and games sent per player, this hour. */
const made = new Map<string, number>();
const sent = new Map<number, number>();
/** When each player last posted to chat (ms), over the last minute. */
const chatSent = new Map<number, number[]>();
let hour = 0;

/** Start the hourly counts again when a new hour begins. */
function thisHour(): void {
    const h = Math.floor(Date.now() / 3.6e6);
    if (h === hour) return;
    hour = h;
    made.clear();
    sent.clear();
}

/** Count a new guest from address `ip`, or refuse once there have been too many this hour. */
export function guestMade(ip: string): void {
    thisHour();
    const n = (made.get(ip) ?? 0) + 1;
    made.set(ip, n);
    if (n > GUESTS_PER_HOUR) throw new HttpError(429, 'Too many new players from here; try later');
}

/** Count a finished game sent by player `id`, or refuse once there have been too many this hour. */
export function resultSent(id: number): void {
    thisHour();
    const n = (sent.get(id) ?? 0) + 1;
    sent.set(id, n);
    if (n > RESULTS_PER_HOUR) throw new HttpError(429, 'Too many games sent; try later');
}

/** Check a player may post another message (at most one every CHAT_GAP ms, CHAT_PER_MINUTE a minute). */
export function chatPace(id: number): void {
    const now = Date.now();
    const times = (chatSent.get(id) ?? []).filter(t => now - t < 60_000);
    if (times.length && now - times[times.length - 1] < CHAT_GAP) throw new HttpError(429, 'Slow down a little');
    if (times.length >= CHAT_PER_MINUTE) throw new HttpError(429, 'Too many messages; wait a moment');
    times.push(now);
    chatSent.set(id, times);
}
