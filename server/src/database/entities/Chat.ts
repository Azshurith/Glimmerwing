import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { Timestamped } from './Columns';

/** A chat message on a channel ('world', or 'direct' for a private message to a friend; lobbies' and guilds' later). */
@Entity('players_messages')
export class ChatRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true })
    id!: string;

    @Column({ name: 'channel_id', type: 'int', unsigned: true })
    channelId!: number;

    @Column({ name: 'player_id', type: 'int', unsigned: true })
    playerId!: number;

    /** Who a private message (on the 'direct' channel) is for; null on a channel everyone reads. */
    @Column({ name: 'to_player_id', type: 'int', unsigned: true, nullable: true })
    toPlayerId!: number | null;

    /** Whose guild a guild chat message (on the 'guild' channel) is for; null elsewhere. */
    @Column({ name: 'guild_id', type: 'int', unsigned: true, nullable: true })
    guildId!: number | null;

    @Column({ type: 'varchar', length: 200 })
    body!: string;
}
