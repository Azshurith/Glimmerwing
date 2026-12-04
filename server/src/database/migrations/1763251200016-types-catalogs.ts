import type { MigrationInterface, QueryRunner } from 'typeorm';

const TABLE = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
const STAMPS = `created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            deleted_at DATETIME NULL`;

/** The kinds of skill: the guilds' tree, and what every fairy has (each named her own way in characters_skills). */
const SKILL_TYPES: [string, string, number][] = [
    ['guild', 'Guild Skill', 1],
    ['character', 'Fairy Skill', 2],
];

/** A fairy's skills: the code, name and place of each, and the characters columns her name and words for it were in. */
const FAIRY_SKILLS: [string, string, number, string | null, string | null][] = [
    ['shot', 'Shot', 1, null, 'shot_text'],
    ['charge', 'Charge Shot', 2, 'charge_name', null],
    ['bomb', 'Bomb', 3, 'bomb_name', 'bomb_text'],
    ['guardian', 'Guardian', 4, 'guardian_name', null],
    ['extra', 'Extra Attack', 5, 'extra_name', null],
];

/** The fairies' stats: the code, name and place of each (the code is the characters column it was in). */
const STATS: [string, string, number][] = [
    ['speed', 'Speed', 1],
    ['burst', 'Burst', 2],
    ['charge_time', 'Charge Time', 3],
    ['hitbox', 'Hitbox', 4],
    ['fever_time', 'Fever Time', 5],
    ['counter_boost', 'Counter Boost', 6],
];

/** The kinds of quest: a guild's weekly ones, and a player's own. */
const QUEST_TYPES: [string, string, number][] = [
    ['guild', 'Guild Quest', 1],
    ['player', 'Player Quest', 2],
];

/**
 * Catalogs split by kind. `types_skills` (guild, character) sorts `skills`, which both `guilds_skills` (a guild's level
 * in each) and the new `characters_skills` (each fairy's name and words for her shot, charge shot, bomb, guardian and
 * Extra Attack, out of the characters columns) point at. `types_stats` and `characters_stats` take her stats out of
 * the characters columns. `types_quests` (guild, player) sorts `quests`, which `guilds_quests` and the new
 * `players_quests` point at.
 */
export class TypesCatalogs1763251200016 implements MigrationInterface {
    name = 'TypesCatalogs1763251200016';

    /** Whether `table` has `column` (an earlier try at this migration may have gone part of the way). */
    private async has(q: QueryRunner, table: string, column: string): Promise<boolean> {
        const [row] = (await q.query(
            `SELECT COUNT(*) AS n FROM information_schema.columns
             WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
            [table, column],
        )) as { n: number | string }[];
        return Number(row.n) > 0;
    }

    /** Make a `types_<name>` catalog and fill it with its rows. */
    private async typeTable(q: QueryRunner, name: string, rows: [string, string, number][]): Promise<void> {
        await q.query(`CREATE TABLE IF NOT EXISTS types_${name} (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            code VARCHAR(16) NOT NULL,
            name VARCHAR(32) NOT NULL,
            sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
            is_enabled TINYINT(1) NOT NULL DEFAULT 1,
            ${STAMPS},
            PRIMARY KEY (id),
            UNIQUE KEY types_${name}_code (code)
        ) ${TABLE}`);
        for (const [code, label, order] of rows)
            await q.query(`INSERT IGNORE INTO types_${name} (code, name, sort_order) VALUES (?, ?, ?)`, [
                code,
                label,
                order,
            ]);
    }

    /** Give `table` a `type_id` into `types_<name>` (right after its id), every row so far of the kind `code`. */
    private async typed(q: QueryRunner, table: string, name: string, code: string): Promise<void> {
        // Each step checks what's there first, so a try that stopped part of the way picks up where it left off.
        if (!(await this.has(q, table, 'type_id')))
            await q.query(`ALTER TABLE ${table} ADD COLUMN type_id INT UNSIGNED NULL AFTER id`);
        await q.query(
            `UPDATE ${table} SET type_id = (SELECT id FROM types_${name} WHERE code = ?) WHERE type_id IS NULL`,
            [code],
        );
        await q.query(`ALTER TABLE ${table} MODIFY type_id INT UNSIGNED NOT NULL`);
        const [fk] = (await q.query(
            `SELECT COUNT(*) AS n FROM information_schema.table_constraints
             WHERE table_schema = DATABASE() AND table_name = ? AND constraint_name = ?
               AND constraint_type = 'FOREIGN KEY'`,
            [table, `${table}_type`],
        )) as { n: number | string }[];
        if (!Number(fk.n))
            await q.query(`ALTER TABLE ${table}
                ADD CONSTRAINT ${table}_type FOREIGN KEY (type_id) REFERENCES types_${name} (id) ON UPDATE CASCADE`);
    }

    /** Make the type catalogs and the new tables, and move the fairies' words and stats into them. */
    async up(q: QueryRunner): Promise<void> {
        // Skills.
        await this.typeTable(q, 'skills', SKILL_TYPES);
        await this.typed(q, 'skills', 'skills', 'guild');
        for (const [code, label] of FAIRY_SKILLS)
            await q.query(
                `INSERT IGNORE INTO skills (type_id, code, name, max_level, base_exp)
                 SELECT id, ?, ?, 1, 0 FROM types_skills WHERE code = 'character'`,
                [code, label],
            );
        await q.query(`CREATE TABLE IF NOT EXISTS characters_skills (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            character_id INT UNSIGNED NOT NULL,
            skill_id INT UNSIGNED NOT NULL,
            name VARCHAR(40) NOT NULL DEFAULT '',
            description VARCHAR(200) NOT NULL DEFAULT '',
            ${STAMPS},
            PRIMARY KEY (id),
            UNIQUE KEY characters_skills_pair (character_id, skill_id),
            CONSTRAINT characters_skills_character FOREIGN KEY (character_id) REFERENCES characters (id)
                ON UPDATE CASCADE ON DELETE CASCADE,
            CONSTRAINT characters_skills_skill FOREIGN KEY (skill_id) REFERENCES skills (id)
                ON UPDATE CASCADE ON DELETE CASCADE
        ) ${TABLE}`);
        if (await this.has(q, 'characters', 'charge_name')) {
            for (const [code, , , nameCol, textCol] of FAIRY_SKILLS)
                await q.query(
                    `INSERT IGNORE INTO characters_skills (character_id, skill_id, name, description)
                     SELECT c.id, s.id, ${nameCol ? `c.${nameCol}` : "''"}, ${textCol ? `c.${textCol}` : "''"}
                     FROM characters c JOIN skills s ON s.code = ?`,
                    [code],
                );
            await q.query(`ALTER TABLE characters DROP COLUMN charge_name, DROP COLUMN bomb_name,
                DROP COLUMN guardian_name, DROP COLUMN extra_name, DROP COLUMN shot_text, DROP COLUMN bomb_text`);
        }
        // Stats.
        await this.typeTable(q, 'stats', STATS);
        await q.query(`CREATE TABLE IF NOT EXISTS characters_stats (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            character_id INT UNSIGNED NOT NULL,
            stat_id INT UNSIGNED NOT NULL,
            value DECIMAL(6, 3) NOT NULL,
            ${STAMPS},
            PRIMARY KEY (id),
            UNIQUE KEY characters_stats_pair (character_id, stat_id),
            CONSTRAINT characters_stats_character FOREIGN KEY (character_id) REFERENCES characters (id)
                ON UPDATE CASCADE ON DELETE CASCADE,
            CONSTRAINT characters_stats_stat FOREIGN KEY (stat_id) REFERENCES types_stats (id)
                ON UPDATE CASCADE ON DELETE CASCADE
        ) ${TABLE}`);
        if (await this.has(q, 'characters', 'speed')) {
            for (const [code] of STATS)
                await q.query(
                    `INSERT IGNORE INTO characters_stats (character_id, stat_id, value)
                     SELECT c.id, t.id, c.${code} FROM characters c JOIN types_stats t ON t.code = ?
                     WHERE c.${code} IS NOT NULL`,
                    [code],
                );
            await q.query(`ALTER TABLE characters DROP COLUMN speed, DROP COLUMN burst, DROP COLUMN charge_time,
                DROP COLUMN hitbox, DROP COLUMN fever_time, DROP COLUMN counter_boost`);
        }
        // Quests.
        await this.typeTable(q, 'quests', QUEST_TYPES);
        await this.typed(q, 'quests', 'quests', 'guild');
        await q.query(`CREATE TABLE IF NOT EXISTS players_quests (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            player_id INT UNSIGNED NOT NULL,
            quest_id INT UNSIGNED NOT NULL,
            week DATE NOT NULL,
            progress INT UNSIGNED NOT NULL DEFAULT 0,
            completed_at DATETIME NULL,
            ${STAMPS},
            PRIMARY KEY (id),
            UNIQUE KEY players_quests_week (player_id, quest_id, week),
            CONSTRAINT players_quests_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE,
            CONSTRAINT players_quests_quest FOREIGN KEY (quest_id) REFERENCES quests (id)
                ON UPDATE CASCADE ON DELETE CASCADE
        ) ${TABLE}`);
    }

    /** Put the fairies' words and stats back on characters and take the new tables away. */
    async down(q: QueryRunner): Promise<void> {
        await q.query('DROP TABLE IF EXISTS players_quests');
        await q.query('ALTER TABLE quests DROP FOREIGN KEY quests_type, DROP COLUMN type_id');
        await q.query('DROP TABLE IF EXISTS types_quests');
        await q.query(`ALTER TABLE characters
            ADD COLUMN speed DECIMAL(5, 3) NULL AFTER blurb, ADD COLUMN burst DECIMAL(5, 3) NULL AFTER speed,
            ADD COLUMN charge_time DECIMAL(5, 3) NULL AFTER burst, ADD COLUMN hitbox DECIMAL(5, 3) NULL AFTER charge_time,
            ADD COLUMN fever_time DECIMAL(5, 3) NULL AFTER hitbox,
            ADD COLUMN counter_boost TINYINT UNSIGNED NULL AFTER fever_time`);
        for (const [code] of STATS)
            await q.query(
                `UPDATE characters c JOIN characters_stats x ON x.character_id = c.id
                 JOIN types_stats t ON t.id = x.stat_id AND t.code = ? SET c.${code} = x.value`,
                [code],
            );
        await q.query('DROP TABLE IF EXISTS characters_stats');
        await q.query('DROP TABLE IF EXISTS types_stats');
        await q.query(`ALTER TABLE characters
            ADD COLUMN charge_name VARCHAR(40) NOT NULL DEFAULT '' AFTER blurb,
            ADD COLUMN bomb_name VARCHAR(40) NOT NULL DEFAULT '' AFTER charge_name,
            ADD COLUMN guardian_name VARCHAR(40) NOT NULL DEFAULT '' AFTER bomb_name,
            ADD COLUMN extra_name VARCHAR(40) NOT NULL DEFAULT '' AFTER guardian_name,
            ADD COLUMN shot_text VARCHAR(200) NOT NULL DEFAULT '' AFTER extra_name,
            ADD COLUMN bomb_text VARCHAR(200) NOT NULL DEFAULT '' AFTER shot_text`);
        for (const [code, , , nameCol, textCol] of FAIRY_SKILLS) {
            const sets = [nameCol && `c.${nameCol} = x.name`, textCol && `c.${textCol} = x.description`].filter(
                Boolean,
            );
            await q.query(
                `UPDATE characters c JOIN characters_skills x ON x.character_id = c.id
                 JOIN skills s ON s.id = x.skill_id AND s.code = ? SET ${sets.join(', ')}`,
                [code],
            );
        }
        await q.query('DROP TABLE IF EXISTS characters_skills');
        await q.query("DELETE s FROM skills s JOIN types_skills t ON t.id = s.type_id AND t.code = 'character'");
        await q.query('ALTER TABLE skills DROP FOREIGN KEY skills_type, DROP COLUMN type_id');
        await q.query('DROP TABLE IF EXISTS types_skills');
    }
}
