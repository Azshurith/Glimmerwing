import type { MigrationInterface, QueryRunner } from 'typeorm';
import { seedGuildCatalog } from '@server/database/seed/GuildCatalogSeed';

const TABLE = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

/** A catalog table's timestamps. */
const STAMPS = `created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            deleted_at DATETIME NULL`;

/**
 * The guilds' catalogs, and their tables pointing at them by id rather than by code or JSON:
 * - `types_roles` (leader, officer, member, in rank order), with `guilds_members.role_id` in place of the enum;
 * - `skills` (each guild skill: name, words, what it gives a level, its highest level and first level's EXP, its
 *   place in the tree, switched on or off) and `skills_requirements` (what opens each), with
 *   `guilds_skills.skill_id` and `guilds.focus_skill_id` in place of codes;
 * - `quests` (each weekly quest: name, target, XP), with `guilds_quests.quest_id` in place of its code;
 * - `guilds_banners` (one row per guild: shape, emblem, frame, pattern, colour), in place of `guilds.banner`.
 * Every step is skipped if an earlier try already made it, so a migration stopped halfway can run again.
 */
export class GuildCatalogs1763251200012 implements MigrationInterface {
    name = 'GuildCatalogs1763251200012';

    /** Whether `table` has `column`. */
    private async has(q: QueryRunner, table: string, column: string): Promise<boolean> {
        const [row] = (await q.query(
            `SELECT COUNT(*) AS n FROM information_schema.columns
             WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
            [table, column],
        )) as { n: number | string }[];
        return Number(row.n) > 0;
    }

    /** Whether `table` has an index (or key) called `name`. */
    private async hasIndex(q: QueryRunner, table: string, name: string): Promise<boolean> {
        const [row] = (await q.query(
            `SELECT COUNT(*) AS n FROM information_schema.statistics
             WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?`,
            [table, name],
        )) as { n: number | string }[];
        return Number(row.n) > 0;
    }

    /** Make the catalogs and move the guild tables onto them. */
    async up(q: QueryRunner): Promise<void> {
        await q.query(`CREATE TABLE IF NOT EXISTS types_roles (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            code VARCHAR(16) NOT NULL,
            name VARCHAR(32) NOT NULL,
            sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
            is_enabled TINYINT(1) NOT NULL DEFAULT 1,
            ${STAMPS},
            PRIMARY KEY (id),
            UNIQUE KEY types_roles_code (code)
        ) ${TABLE}`);
        await q.query(`CREATE TABLE IF NOT EXISTS skills (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            code VARCHAR(24) NOT NULL,
            name VARCHAR(40) NOT NULL,
            description VARCHAR(200) NOT NULL DEFAULT '',
            effect_label VARCHAR(32) NOT NULL DEFAULT '',
            effect_unit VARCHAR(16) NOT NULL DEFAULT '',
            effect_base INT NOT NULL DEFAULT 0,
            effect_step INT NOT NULL DEFAULT 0,
            max_level TINYINT UNSIGNED NOT NULL DEFAULT 10,
            base_exp INT UNSIGNED NOT NULL DEFAULT 300,
            tree_col TINYINT UNSIGNED NOT NULL DEFAULT 0,
            tree_row DECIMAL(4, 1) NOT NULL DEFAULT 0,
            is_enabled TINYINT(1) NOT NULL DEFAULT 1,
            ${STAMPS},
            PRIMARY KEY (id),
            UNIQUE KEY skills_code (code)
        ) ${TABLE}`);
        await q.query(`CREATE TABLE IF NOT EXISTS skills_requirements (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            skill_id INT UNSIGNED NOT NULL,
            requires_skill_id INT UNSIGNED NOT NULL,
            level TINYINT UNSIGNED NOT NULL DEFAULT 1,
            ${STAMPS},
            PRIMARY KEY (id),
            UNIQUE KEY skills_requirements_pair (skill_id, requires_skill_id),
            CONSTRAINT skills_requirements_skill FOREIGN KEY (skill_id) REFERENCES skills (id) ON DELETE CASCADE,
            CONSTRAINT skills_requirements_requires FOREIGN KEY (requires_skill_id) REFERENCES skills (id)
                ON DELETE CASCADE
        ) ${TABLE}`);
        await q.query(`CREATE TABLE IF NOT EXISTS quests (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            code VARCHAR(16) NOT NULL,
            name VARCHAR(60) NOT NULL,
            target INT UNSIGNED NOT NULL,
            xp INT UNSIGNED NOT NULL,
            sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
            is_enabled TINYINT(1) NOT NULL DEFAULT 1,
            ${STAMPS},
            PRIMARY KEY (id),
            UNIQUE KEY quests_code (code)
        ) ${TABLE}`);
        await q.query(`CREATE TABLE IF NOT EXISTS guilds_banners (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            guild_id INT UNSIGNED NOT NULL,
            shape TINYINT UNSIGNED NOT NULL DEFAULT 0,
            emblem TINYINT UNSIGNED NOT NULL DEFAULT 0,
            frame TINYINT UNSIGNED NOT NULL DEFAULT 1,
            pattern TINYINT UNSIGNED NOT NULL DEFAULT 0,
            color TINYINT UNSIGNED NOT NULL DEFAULT 0,
            ${STAMPS},
            PRIMARY KEY (id),
            UNIQUE KEY guilds_banners_guild (guild_id),
            CONSTRAINT guilds_banners_guild FOREIGN KEY (guild_id) REFERENCES guilds (id) ON DELETE CASCADE
        ) ${TABLE}`);
        await seedGuildCatalog(q.manager);

        // guilds_members.role → role_id.
        if (!(await this.has(q, 'guilds_members', 'role_id'))) {
            await q.query('ALTER TABLE guilds_members ADD COLUMN role_id INT UNSIGNED NULL AFTER player_id');
            await q.query('UPDATE guilds_members m JOIN types_roles r ON r.code = m.role SET m.role_id = r.id');
            await q.query(
                `UPDATE guilds_members SET role_id = (SELECT id FROM types_roles WHERE code = 'member')
                 WHERE role_id IS NULL`,
            );
            await q.query(
                `ALTER TABLE guilds_members MODIFY role_id INT UNSIGNED NOT NULL,
                 ADD CONSTRAINT guilds_members_role FOREIGN KEY (role_id) REFERENCES types_roles (id)`,
            );
        }
        if (await this.has(q, 'guilds_members', 'role')) await q.query('ALTER TABLE guilds_members DROP COLUMN role');

        // guilds_skills.code → skill_id.
        if (!(await this.has(q, 'guilds_skills', 'skill_id'))) {
            await q.query('ALTER TABLE guilds_skills ADD COLUMN skill_id INT UNSIGNED NULL AFTER guild_id');
            await q.query('UPDATE guilds_skills g JOIN skills s ON s.code = g.code SET g.skill_id = s.id');
            await q.query('DELETE FROM guilds_skills WHERE skill_id IS NULL');
            await q.query(
                `ALTER TABLE guilds_skills MODIFY skill_id INT UNSIGNED NOT NULL,
                 ADD UNIQUE KEY guilds_skills_skill (guild_id, skill_id),
                 ADD CONSTRAINT guilds_skills_skill_ref FOREIGN KEY (skill_id) REFERENCES skills (id)`,
            );
        }
        if (await this.hasIndex(q, 'guilds_skills', 'guilds_skills_code'))
            await q.query('ALTER TABLE guilds_skills DROP INDEX guilds_skills_code');
        if (await this.has(q, 'guilds_skills', 'code')) await q.query('ALTER TABLE guilds_skills DROP COLUMN code');

        // guilds.focus_skill → focus_skill_id.
        if (!(await this.has(q, 'guilds', 'focus_skill_id'))) {
            await q.query('ALTER TABLE guilds ADD COLUMN focus_skill_id INT UNSIGNED NULL AFTER xp');
            if (await this.has(q, 'guilds', 'focus_skill'))
                await q.query('UPDATE guilds g JOIN skills s ON s.code = g.focus_skill SET g.focus_skill_id = s.id');
            await q.query(
                `ALTER TABLE guilds ADD CONSTRAINT guilds_focus_skill FOREIGN KEY (focus_skill_id)
                 REFERENCES skills (id) ON DELETE SET NULL`,
            );
        }
        if (await this.has(q, 'guilds', 'focus_skill')) await q.query('ALTER TABLE guilds DROP COLUMN focus_skill');

        // guilds_quests.code → quest_id.
        if (!(await this.has(q, 'guilds_quests', 'quest_id'))) {
            await q.query('ALTER TABLE guilds_quests ADD COLUMN quest_id INT UNSIGNED NULL AFTER week');
            await q.query('UPDATE guilds_quests g JOIN quests x ON x.code = g.code SET g.quest_id = x.id');
            await q.query('DELETE FROM guilds_quests WHERE quest_id IS NULL');
            await q.query(
                `ALTER TABLE guilds_quests MODIFY quest_id INT UNSIGNED NOT NULL,
                 ADD UNIQUE KEY guilds_quests_week (guild_id, week, quest_id),
                 ADD CONSTRAINT guilds_quests_quest FOREIGN KEY (quest_id) REFERENCES quests (id)`,
            );
        }
        if (await this.hasIndex(q, 'guilds_quests', 'guilds_quests_done'))
            await q.query('ALTER TABLE guilds_quests DROP INDEX guilds_quests_done');
        if (await this.has(q, 'guilds_quests', 'code')) await q.query('ALTER TABLE guilds_quests DROP COLUMN code');

        // guilds.banner (JSON) → guilds_banners.
        if (await this.has(q, 'guilds', 'banner')) {
            await q.query(
                `INSERT IGNORE INTO guilds_banners (guild_id, shape, emblem, frame, pattern, color)
                 SELECT id,
                    COALESCE(JSON_VALUE(banner, '$.shape'), 0),
                    COALESCE(JSON_VALUE(banner, '$.emblem'), 0),
                    COALESCE(JSON_VALUE(banner, '$.frame'), 1),
                    COALESCE(JSON_VALUE(banner, '$.pattern'), 0),
                    COALESCE(JSON_VALUE(banner, '$.color'), 0)
                 FROM guilds`,
            );
            await q.query('ALTER TABLE guilds DROP COLUMN banner');
        }
    }

    /** Put the codes and the JSON banner back, and drop the catalogs. */
    async down(q: QueryRunner): Promise<void> {
        await q.query(`ALTER TABLE guilds ADD COLUMN banner LONGTEXT NULL CHECK (JSON_VALID(banner)) AFTER leader_id`);
        await q.query(
            `UPDATE guilds g JOIN guilds_banners b ON b.guild_id = g.id
             SET g.banner = JSON_OBJECT('shape', b.shape, 'emblem', b.emblem, 'frame', b.frame,
                'pattern', b.pattern, 'color', b.color)`,
        );
        await q.query('DROP TABLE IF EXISTS guilds_banners');
        await q.query('ALTER TABLE guilds_quests ADD COLUMN code VARCHAR(16) NULL AFTER week');
        await q.query('UPDATE guilds_quests g JOIN quests x ON x.id = g.quest_id SET g.code = x.code');
        await q.query(
            `ALTER TABLE guilds_quests DROP FOREIGN KEY guilds_quests_quest, DROP INDEX guilds_quests_week,
             DROP COLUMN quest_id, ADD UNIQUE KEY guilds_quests_done (guild_id, week, code)`,
        );
        await q.query(`ALTER TABLE guilds ADD COLUMN focus_skill VARCHAR(24) NULL DEFAULT 'expansion' AFTER xp`);
        await q.query('UPDATE guilds g JOIN skills s ON s.id = g.focus_skill_id SET g.focus_skill = s.code');
        await q.query('ALTER TABLE guilds DROP FOREIGN KEY guilds_focus_skill, DROP COLUMN focus_skill_id');
        await q.query('ALTER TABLE guilds_skills ADD COLUMN code VARCHAR(24) NULL AFTER guild_id');
        await q.query('UPDATE guilds_skills g JOIN skills s ON s.id = g.skill_id SET g.code = s.code');
        await q.query(
            `ALTER TABLE guilds_skills DROP FOREIGN KEY guilds_skills_skill_ref, DROP INDEX guilds_skills_skill,
             DROP COLUMN skill_id, ADD UNIQUE KEY guilds_skills_code (guild_id, code)`,
        );
        await q.query(
            `ALTER TABLE guilds_members ADD COLUMN role ENUM('leader', 'officer', 'member') NOT NULL
             DEFAULT 'member' AFTER player_id`,
        );
        await q.query('UPDATE guilds_members m JOIN types_roles r ON r.id = m.role_id SET m.role = r.code');
        await q.query('ALTER TABLE guilds_members DROP FOREIGN KEY guilds_members_role, DROP COLUMN role_id');
        for (const t of ['quests', 'skills_requirements', 'skills', 'types_roles'])
            await q.query(`DROP TABLE IF EXISTS ${t}`);
    }
}
