// Turning what a browser sent into values the server can trust: numbers in range and display names.
import { randomBytes } from 'node:crypto';
import { HttpError } from './HttpError';

/** A finite number clamped to [lo, hi], or the fallback. */
export function num(v: unknown, lo: number, hi: number, fallback = 0): number {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
}

/** A whole number clamped to [lo, hi]. */
export const int = (v: unknown, lo: number, hi: number, fallback = 0) => Math.round(num(v, lo, hi, fallback));

/** A string, or '' for anything else. */
export const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** A display name: printable, trimmed, 1 to 24 characters. */
export function playerName(v: unknown): string {
    const s = String(v ?? '')
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u001f\u007f<>]/g, '')
        .trim()
        .slice(0, 24);
    if (!s) throw new HttpError(400, 'Bad name');
    return s;
}

/** A name for a new guest. */
export const guestName = () => `Guest-${randomBytes(2).toString('hex').toUpperCase()}`;
