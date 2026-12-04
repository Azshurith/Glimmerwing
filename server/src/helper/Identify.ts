// Who a WebSocket belongs to, from the account token its first message carries.
import { playerForToken } from './Auth';
import type { Connection } from '@server/network/Connection';
import type { Store } from '@server/repository/Store';

/** Learn whose connection this is (once), so a match can count for them and news can reach them. */
export async function identify(c: Connection, store: Store | null, token: unknown): Promise<void> {
    if (!store || c.player !== undefined) return;
    c.player = await playerForToken(store, token);
}
