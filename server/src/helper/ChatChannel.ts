// The open chat channels a request may name in its path (/api/chat/<channel>).
import { HttpError } from './HttpError';
import type { ChannelRef, Store } from '@server/repository/Store';

/** The chat channel `code` names, or a 404 (unknown, switched off or deleted). */
export async function chatChannel(s: Store, code: string): Promise<ChannelRef> {
    // Private messages and guild chat have routes of their own; nobody reads those channels whole.
    const id = code === 'direct' || code === 'guild' ? null : await s.channelId(code);
    if (id == null) throw new HttpError(404, 'No such chat channel');
    return { code, id };
}
