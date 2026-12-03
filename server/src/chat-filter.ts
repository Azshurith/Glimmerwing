// What the server does to a chat message before keeping it: control characters out, spaces tidied, the length
// capped, and a short list of slurs and swear words (English and Filipino) masked with stars.

/** The longest message kept, in characters. */
export const CHAT_MAX = 140;

/** Words masked wherever they appear inside a word, case aside. */
const MASKED = [
    'fuck',
    'shit',
    'bitch',
    'cunt',
    'nigger',
    'nigga',
    'faggot',
    'retard',
    'putangina',
    'tangina',
    'puta',
    'gago',
    'ulol',
    'pakyu',
    'kupal',
    'tarantado',
];
const PATTERN = new RegExp(MASKED.join('|'), 'gi');

/** A message as it's kept: cleaned, capped and masked; empty when nothing's left of it. */
export function cleanChat(v: unknown): string {
    const s = String(v ?? '')
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return [...s]
        .slice(0, CHAT_MAX)
        .join('')
        .replace(PATTERN, w => '*'.repeat(w.length));
}

/**
 * Clean text that isn't a chat message (a guild's name, motto or notice): control characters out, spaces folded
 * (line breaks kept where `lines` allows, at most that many lines), trimmed, at most `max` characters, and the same
 * words masked as in chat.
 */
export function cleanText(v: unknown, max: number, lines = 1): string {
    const raw = typeof v === 'string' ? v : '';
    const kept = raw
        .split(/\r?\n/)
        .map(l =>
            l
                // eslint-disable-next-line no-control-regex
                .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim(),
        )
        .filter((l, i, all) => l || (i > 0 && i < all.length - 1))
        .slice(0, lines)
        .join('\n')
        .trim();
    return [...kept]
        .slice(0, max)
        .join('')
        .replace(PATTERN, w => '*'.repeat(w.length));
}
