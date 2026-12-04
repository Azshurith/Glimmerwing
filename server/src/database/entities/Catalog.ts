import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { Timestamped, asJson, asNumber } from './Columns';
import type { MonsterRole, SpriteAtlas } from '@/types';

/** A fairy on the roster. One that's disabled (or deleted) can't be picked, and games with her aren't counted. */
@Entity('characters')
export class Character extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    /** The game's own id for it (e.g. 'pip', 'forest', 'cpu'). */
    @Column({ type: 'varchar', length: 16 })
    code!: string;

    @Column({ type: 'varchar', length: 32 })
    name!: string;

    /** What the game says of her (her skills' names and words are in characters_skills, her stats in characters_stats). */
    @Column({ type: 'varchar', length: 300, default: '' })
    blurb!: string;

    /** Her spritesheet (a PNG; never read unless asked for) and its layout, or null for a fairy drawn in code. */
    @Column({ name: 'sprite_sheet', type: 'mediumblob', nullable: true, select: false })
    spriteSheet!: Buffer | null;

    @Column({ name: 'sprite_atlas', type: 'longtext', nullable: true, transformer: asJson })
    spriteAtlas!: SpriteAtlas | null;

    @Column({ name: 'is_enabled', type: 'boolean', default: true })
    isEnabled!: boolean;
}

/** A map (a stage). One that's disabled (or deleted) can't be played on. */
@Entity('maps')
export class GameMap extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    /** The game's own id for it (e.g. 'pip', 'forest', 'cpu'). */
    @Column({ type: 'varchar', length: 16 })
    code!: string;

    @Column({ type: 'varchar', length: 32 })
    name!: string;

    /** What the stage's card says of it. */
    @Column({ type: 'varchar', length: 300, default: '' })
    blurb!: string;

    /** Its monster sheet (a PNG; never read unless asked for), cell size and overlay row (see maps_monsters). */
    @Column({ name: 'monster_sheet', type: 'mediumblob', nullable: true, select: false })
    monsterSheet!: Buffer | null;

    @Column({ name: 'monster_cell', type: 'smallint', unsigned: true, nullable: true })
    monsterCell!: number | null;

    @Column({ name: 'monster_overlay_row', type: 'tinyint', unsigned: true, nullable: true })
    monsterOverlayRow!: number | null;

    @Column({ name: 'is_enabled', type: 'boolean', default: true })
    isEnabled!: boolean;
}

/** A game mode (cpu, versus, endless, online). One that's disabled (or deleted) can't be played or counted. */
@Entity('types_modes')
export class ModeType extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    /** The game's own id for it (e.g. 'pip', 'forest', 'cpu'). */
    @Column({ type: 'varchar', length: 12 })
    code!: string;

    @Column({ type: 'varchar', length: 32 })
    name!: string;

    /** The line under its name on the lobby's mode picker. */
    @Column({ type: 'varchar', length: 80, default: '' })
    description!: string;

    @Column({ name: 'is_enabled', type: 'boolean', default: true })
    isEnabled!: boolean;
}

/** A chat channel ('world' for now). One that's disabled (or deleted) can't be read or posted to. */
@Entity('types_channels')
export class ChannelType extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    /** The API's own id for it (e.g. 'world'). */
    @Column({ type: 'varchar', length: 16 })
    code!: string;

    @Column({ type: 'varchar', length: 32 })
    name!: string;

    @Column({ name: 'is_enabled', type: 'boolean', default: true })
    isEnabled!: boolean;
}

/** A kind of monster ('slime', 'bat'), whatever map it's on: its code and its own name. */
@Entity('monsters')
export class Monster extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ type: 'varchar', length: 16 })
    code!: string;

    @Column({ type: 'varchar', length: 32 })
    name!: string;
}

/** A monster on a map's sheet: which kind, what it's called there, what it plays in a formation, and its row. */
@Entity('maps_monsters')
export class MapMonster extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ name: 'map_id', type: 'int', unsigned: true })
    mapId!: number;

    @Column({ name: 'monster_id', type: 'int', unsigned: true })
    monsterId!: number;

    @Column({ type: 'varchar', length: 32 })
    name!: string;

    @Column({ type: 'enum', enum: ['plain', 'big', 'shelled', 'spinner'] })
    role!: MonsterRole;

    @Column({ name: 'sheet_row', type: 'tinyint', unsigned: true })
    sheetRow!: number;
}

/** A guild member's role (leader, officer, member), in rank order. */
@Entity('types_roles')
export class RoleType extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ type: 'varchar', length: 16 })
    code!: string;

    @Column({ type: 'varchar', length: 32 })
    name!: string;

    /** Its place among the roles, highest first. */
    @Column({ name: 'sort_order', type: 'tinyint', unsigned: true, default: 0 })
    sortOrder!: number;

    @Column({ name: 'is_enabled', type: 'boolean', default: true })
    isEnabled!: boolean;
}

/**
 * A skill: a guild skill, or one of the skills every fairy has (her shot, charge shot, bomb, guardian and Extra Attack,
 * which characters_skills names her own way). A guild skill has its name and words, what it gives (effect_base and effect_step a level, read as effect_label and
 * effect_unit), its highest level and the EXP its first level takes, and its place in the tree. One that's disabled
 * (or deleted) can't be seen or grown, and gives what it would before its first level.
 */
@Entity('skills')
export class SkillRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    /** Its kind (types_skills): a guild's, or one every fairy has. */
    @Column({ name: 'type_id', type: 'int', unsigned: true })
    typeId!: number;

    @Column({ type: 'varchar', length: 24 })
    code!: string;

    @Column({ type: 'varchar', length: 40 })
    name!: string;

    @Column({ type: 'varchar', length: 200, default: '' })
    description!: string;

    @Column({ name: 'effect_label', type: 'varchar', length: 32, default: '' })
    effectLabel!: string;

    @Column({ name: 'effect_unit', type: 'varchar', length: 16, default: '' })
    effectUnit!: string;

    @Column({ name: 'effect_base', type: 'int', default: 0 })
    effectBase!: number;

    @Column({ name: 'effect_step', type: 'int', default: 0 })
    effectStep!: number;

    @Column({ name: 'max_level', type: 'tinyint', unsigned: true, default: 10 })
    maxLevel!: number;

    @Column({ name: 'base_exp', type: 'int', unsigned: true, default: 300 })
    baseExp!: number;

    @Column({ name: 'tree_col', type: 'tinyint', unsigned: true, default: 0 })
    treeCol!: number;

    @Column({ name: 'tree_row', type: 'decimal', precision: 4, scale: 1, default: 0 })
    treeRow!: string;

    @Column({ name: 'is_enabled', type: 'boolean', default: true })
    isEnabled!: boolean;
}

/** What opens a skill: another skill that must reach a level first. */
@Entity('skills_requirements')
export class SkillRequirementRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ name: 'skill_id', type: 'int', unsigned: true })
    skillId!: number;

    @Column({ name: 'requires_skill_id', type: 'int', unsigned: true })
    requiresSkillId!: number;

    @Column({ type: 'tinyint', unsigned: true, default: 1 })
    level!: number;
}

/** A quest (a guild's weekly one or a player's own): what to do, how much, and the XP it brings. One that's disabled isn't set. */
@Entity('quests')
export class QuestRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    /** Its kind (types_quests): a guild's weekly quest, or a player's own. */
    @Column({ name: 'type_id', type: 'int', unsigned: true })
    typeId!: number;

    @Column({ type: 'varchar', length: 16 })
    code!: string;

    @Column({ type: 'varchar', length: 60 })
    name!: string;

    @Column({ type: 'int', unsigned: true })
    target!: number;

    @Column({ type: 'int', unsigned: true })
    xp!: number;

    @Column({ name: 'sort_order', type: 'tinyint', unsigned: true, default: 0 })
    sortOrder!: number;

    @Column({ name: 'is_enabled', type: 'boolean', default: true })
    isEnabled!: boolean;
}

/** A kind of skill ('guild', 'character'), of quest ('guild', 'player') or a fairy's stat ('speed'): a type catalog. */
abstract class TypeRow extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ type: 'varchar', length: 16 })
    code!: string;

    @Column({ type: 'varchar', length: 32 })
    name!: string;

    /** Its place in its list. */
    @Column({ name: 'sort_order', type: 'tinyint', unsigned: true, default: 0 })
    sortOrder!: number;

    @Column({ name: 'is_enabled', type: 'boolean', default: true })
    isEnabled!: boolean;
}

/** The kinds of skill: the guilds' tree ('guild') and the skills every fairy has ('character'). */
@Entity('types_skills')
export class SkillType extends TypeRow {}

/** The kinds of quest: a guild's weekly ones ('guild') and a player's own ('player'). */
@Entity('types_quests')
export class QuestType extends TypeRow {}

/** The fairies' stats ('speed', 'burst', 'charge_time', 'hitbox', 'fever_time', 'counter_boost'). */
@Entity('types_stats')
export class StatType extends TypeRow {}

/** A fairy's own skill: which of the skills every fairy has, and her name and words for it ('' for the usual). */
@Entity('characters_skills')
export class CharacterSkill extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ name: 'character_id', type: 'int', unsigned: true })
    characterId!: number;

    @Column({ name: 'skill_id', type: 'int', unsigned: true })
    skillId!: number;

    @Column({ type: 'varchar', length: 40, default: '' })
    name!: string;

    @Column({ type: 'varchar', length: 200, default: '' })
    description!: string;
}

/** One of a fairy's stats (a multiplier, or the counter boost in levels). */
@Entity('characters_stats')
export class CharacterStat extends Timestamped {
    @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
    id!: number;

    @Column({ name: 'character_id', type: 'int', unsigned: true })
    characterId!: number;

    @Column({ name: 'stat_id', type: 'int', unsigned: true })
    statId!: number;

    @Column({ type: 'decimal', precision: 6, scale: 3, transformer: asNumber })
    value!: number;
}
