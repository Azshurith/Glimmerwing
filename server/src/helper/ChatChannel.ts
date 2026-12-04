// The open chat channels a request may name in its path (/api/chat/<channel>).
import { HttpError } from './HttpError';
import type { Store } from '@server/repository/Store';
import type { ChannelRef } from '@server/interfaces';

/** The chat channel `code` names, or a 404 (unknown, switched off or deleted). */
export function chatChannel(s: Store, code: string): ChannelRef {
    // Private messages and guild chat have routes of their own; nobody reads those channels whole.
    const id = code === 'direct' || code === 'guild' ? null : s.channelId(code);
    if (id == null) throw new HttpError(404, 'No such chat channel');
    return { code, id };
}
