import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { Timestamped } from './Columns';

/** How a player stands with another: a request they sent, friends (a row each way), or someone they blocked. */
@Entity('players_friends')
export class FriendRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ name: 'player_id', type: 'int', unsigned: true })
    playerId!: number;

    @Column({ name: 'friend_id', type: 'int', unsigned: true })
    friendId!: number;

    @Column({ type: 'enum', enum: ['pending', 'accepted', 'blocked'] })
    status!: 'pending' | 'accepted' | 'blocked';

    /** Starred by the player, so they're listed first. */
    @Column({ name: 'is_favorite', type: 'tinyint', width: 1, default: 0 })
    isFavorite!: number;
}

/** A gift one friend sent another on a day (one a day per friend), and the stardust it was worth. */
@Entity('players_gifts')
export class GiftRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ name: 'player_id', type: 'int', unsigned: true })
    playerId!: number;

    @Column({ name: 'to_player_id', type: 'int', unsigned: true })
    toPlayerId!: number;

    @Column({ type: 'date' })
    day!: string;

    @Column({ type: 'int', unsigned: true })
    stardust!: number;
}
