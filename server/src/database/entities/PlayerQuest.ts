import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { Timestamped } from './Columns';

/** A player's own quest for a week (a `quests` row of the 'player' kind): how far they've got and when it was done. */
@Entity('players_quests')
export class PlayerQuestRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ name: 'player_id', type: 'int', unsigned: true })
    playerId!: number;

    @Column({ name: 'quest_id', type: 'int', unsigned: true })
    questId!: number;

    @Column({ type: 'date' })
    week!: string;

    @Column({ type: 'int', unsigned: true, default: 0 })
    progress!: number;

    @Column({ name: 'completed_at', type: 'datetime', nullable: true })
    completedAt!: Date | null;
}
