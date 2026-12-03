import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { Timestamped, asJson, asNumber } from './columns';
import type { GuildBanner } from '@/types';

/** A guild: its name, tag, motto, notice, leader, banner, whether anyone may join at once, and its XP. */
@Entity('guilds')
export class GuildRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ type: 'varchar', length: 32 })
    name!: string;

    @Column({ type: 'varchar', length: 12 })
    tag!: string;

    @Column({ type: 'varchar', length: 60, default: '' })
    motto!: string;

    @Column({ type: 'varchar', length: 300, default: '' })
    notice!: string;

    @Column({ name: 'leader_id', type: 'int', unsigned: true })
    leaderId!: number;

    @Column({ type: 'longtext', transformer: asJson })
    banner!: GuildBanner;

    @Column({ name: 'is_open', type: 'tinyint', width: 1, default: 1 })
    isOpen!: number;

    @Column({ type: 'bigint', unsigned: true, default: 0, transformer: asNumber })
    xp!: number;
}

/** A player in a guild (one row per player, reused when they join another): their role and the XP they've brought. */
@Entity('guilds_members')
export class GuildMemberRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ name: 'guild_id', type: 'int', unsigned: true })
    guildId!: number;

    @Column({ name: 'player_id', type: 'int', unsigned: true })
    playerId!: number;

    @Column({ type: 'enum', enum: ['leader', 'officer', 'member'], default: 'member' })
    role!: 'leader' | 'officer' | 'member';

    @Column({ type: 'bigint', unsigned: true, default: 0, transformer: asNumber })
    contributed!: number;
}

/** A player asking to join a guild. */
@Entity('guilds_requests')
export class GuildRequestRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ name: 'guild_id', type: 'int', unsigned: true })
    guildId!: number;

    @Column({ name: 'player_id', type: 'int', unsigned: true })
    playerId!: number;
}

/** A member's daily guild gift, and the stardust it was worth. */
@Entity('guilds_gifts')
export class GuildGiftRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ name: 'guild_id', type: 'int', unsigned: true })
    guildId!: number;

    @Column({ name: 'player_id', type: 'int', unsigned: true })
    playerId!: number;

    @Column({ type: 'date' })
    day!: string;

    @Column({ type: 'int', unsigned: true })
    stardust!: number;
}

/** A weekly quest a guild has finished (its XP given once). */
@Entity('guilds_quests')
export class GuildQuestRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ name: 'guild_id', type: 'int', unsigned: true })
    guildId!: number;

    @Column({ type: 'date' })
    week!: string;

    @Column({ type: 'varchar', length: 16 })
    code!: string;
}
