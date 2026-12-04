// Chat messages as the API hands them out, with their writers' looks: shared by World chat, private messages and
// guild chat.
import { In } from 'typeorm';
import type { DataSource } from 'typeorm';
import type { ChatRow } from '@server/database/entities/Chat';
import { Player } from '@server/database/entities/Player';
import type { ChatMessage } from '@/types';

/** Messages (newest first, as fetched) oldest first, each with its writer; a deleted player's are left out. */
export async function messagesOf(db: DataSource, rows: ChatRow[], channel: string): Promise<ChatMessage[]> {
    const ids = [...new Set(rows.map(r => r.playerId))];
    const writers = ids.length ? await db.getRepository(Player).findBy({ id: In(ids) }) : [];
    const by = new Map(writers.map(p => [p.id, p]));
    const out: ChatMessage[] = [];
    for (const r of [...rows].reverse()) {
        const p = by.get(r.playerId);
        if (!p) continue;
        out.push({
            id: Number(r.id),
            channel,
            playerId: p.id,
            name: p.name,
            body: r.body,
            at: new Date(r.createdAt).toISOString(),
            look: { avatar: p.avatar, frame: p.avatarFrame, bubble: p.chatBubble },
        });
    }
    return out;
}
