import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { Timestamped, asNumber } from './columns';

/** A guild: its name, tag, motto, notice, leader, whether anyone may join at once, its XP and its focus skill. */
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

    @Column({ name: 'is_open', type: 'tinyint', width: 1, default: 1 })
    isOpen!: number;

    @Column({ type: 'bigint', unsigned: true, default: 0, transformer: asNumber })
    xp!: number;

    /** The skill the leader or an officer has made the guild's focus (the one members cooperate on). */
    @Column({ name: 'focus_skill_id', type: 'int', unsigned: true, nullable: true })
    focusSkillId!: number | null;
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

    /** Their role: a types_roles row (leader, officer or member). */
    @Column({ name: 'role_id', type: 'int', unsigned: true })
    roleId!: number;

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

/** Where a guild stands with a skill: its level and the EXP toward the next. */
@Entity('guilds_skills')
export class GuildSkillRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ name: 'guild_id', type: 'int', unsigned: true })
    guildId!: number;

    @Column({ name: 'skill_id', type: 'int', unsigned: true })
    skillId!: number;

    @Column({ type: 'int', unsigned: true, default: 0 })
    level!: number;

    @Column({ type: 'int', unsigned: true, default: 0 })
    exp!: number;
}

/** How many times a member cooperated on their guild's skills on a day. */
@Entity('guilds_cooperations')
export class GuildCooperationRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ name: 'guild_id', type: 'int', unsigned: true })
    guildId!: number;

    @Column({ name: 'player_id', type: 'int', unsigned: true })
    playerId!: number;

    @Column({ type: 'date' })
    day!: string;

    @Column({ type: 'int', unsigned: true, default: 0 })
    count!: number;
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

    @Column({ name: 'quest_id', type: 'int', unsigned: true })
    questId!: number;
}

/** A guild's banner: its cloth's shape, the emblem on it, its frame, a pattern and its colour (each a choice). */
@Entity('guilds_banners')
export class GuildBannerRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ name: 'guild_id', type: 'int', unsigned: true })
    guildId!: number;

    @Column({ type: 'tinyint', unsigned: true, default: 0 })
    shape!: number;

    @Column({ type: 'tinyint', unsigned: true, default: 0 })
    emblem!: number;

    @Column({ type: 'tinyint', unsigned: true, default: 1 })
    frame!: number;

    @Column({ type: 'tinyint', unsigned: true, default: 0 })
    pattern!: number;

    @Column({ type: 'tinyint', unsigned: true, default: 0 })
    color!: number;
}
