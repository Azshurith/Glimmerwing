// Guests prove who they are with a random token; the database keeps only its SHA-256.
import { createHash } from 'node:crypto';
import type { Store } from '@server/repository/Store';
import type { PlayerRef } from '@server/interfaces';

/** The shape of a token a browser may send. */
export const TOKEN = /^[A-Za-z0-9_-]{20,128}$/;

/** SHA-256 of a token, as stored. */
export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

/** The player a token belongs to (and note they were seen), or null. */
export async function playerForToken(store: Store | null, token: unknown): Promise<PlayerRef | null> {
    if (!store || typeof token !== 'string' || !TOKEN.test(token)) return null;
    return store.playerByToken(hashToken(token));
}
