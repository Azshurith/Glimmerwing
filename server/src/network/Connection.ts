// One open WebSocket: its socket and what's come in on it so far, whose it is, and what it's doing (in a match,
// or a game's live connection).
import type { Duplex } from 'node:stream';
import type { OnlineMatch } from '@/server/online';
import type { PlayerRef } from '@server/interfaces';

/** A WebSocket frame. */
export function frame(opcode: number, payload: Buffer): Buffer {
    const n = payload.length;
    let head: Buffer;
    if (n < 126) head = Buffer.from([0x80 | opcode, n]);
    else if (n < 65536) head = Buffer.from([0x80 | opcode, 126, n >> 8, n & 255]);
    else {
        head = Buffer.alloc(10);
        head[0] = 0x80 | opcode;
        head[1] = 127;
        head.writeBigUInt64BE(BigInt(n), 2);
    }
    return Buffer.concat([head, payload]);
}

/** One open connection. */
export class Connection {
    /** Whether it answered the last ping. */
    alive = true;
    /** Bytes in that don't make a whole frame yet, and a message's frames so far. */
    buf = Buffer.alloc(0);
    frag: Buffer[] = [];
    closed = false;
    /** Who's playing (undefined until they've said; null for a guest the server doesn't know). */
    player?: PlayerRef | null;
    /** The rival's connection and the match they're in, and this one's seat in it. */
    peer: Connection | null = null;
    match: OnlineMatch | null = null;
    seat: 0 | 1 = 0;
    /** Whether this is a game's live connection (news and presence), not one for playing. */
    live = false;
    /** The token its requests last came with, and the player it named (so it's looked up once). */
    token: string | null = null;
    asker: PlayerRef | null = null;

    constructor(
        readonly socket: Duplex,
        /** The address it came from (for limits on making guests). */
        readonly ip = '',
    ) {}

    /** Send a message. */
    send(obj: object): void {
        if (!this.closed) this.socket.write(frame(1, Buffer.from(JSON.stringify(obj))));
    }
}
