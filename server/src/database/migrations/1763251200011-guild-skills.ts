import type { MigrationInterface, QueryRunner } from 'typeorm';

const TABLE = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

/**
 * Guild skills. `guilds_skills` is where a guild stands with each skill it has started (its level and the EXP toward
 * the next); `guilds_cooperations` counts each member's cooperations a day; `guilds.focus_skill` is the skill the
 * leader or an officer has made the guild's focus (the one members cooperate on); `players.crests` is a player's
 * guild crests, earned by counted games while in a guild and spent on cooperations.
 */
export class GuildSkills1763251200011 implements MigrationInterface {
    name = 'GuildSkills1763251200011';

    /** Whether `table` has `column` already (an earlier try at this migration may have added it). */
    private async has(q: QueryRunner, table: string, column: string): Promise<boolean> {
        const [row] = (await q.query(
            `SELECT COUNT(*) AS n FROM information_schema.columns
             WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
            [table, column],
        )) as { n: number | string }[];
        return Number(row.n) > 0;
    }

    /** Make the tables and columns. */
    async up(q: QueryRunner): Promise<void> {
        await q.query(`CREATE TABLE IF NOT EXISTS guilds_skills (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            guild_id INT UNSIGNED NOT NULL,
            code VARCHAR(24) NOT NULL,
            level INT UNSIGNED NOT NULL DEFAULT 0,
            exp INT UNSIGNED NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            deleted_at DATETIME NULL,
            PRIMARY KEY (id),
            UNIQUE KEY guilds_skills_code (guild_id, code),
            CONSTRAINT guilds_skills_guild FOREIGN KEY (guild_id) REFERENCES guilds (id) ON DELETE CASCADE
        ) ${TABLE}`);
        await q.query(`CREATE TABLE IF NOT EXISTS guilds_cooperations (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            guild_id INT UNSIGNED NOT NULL,
            player_id INT UNSIGNED NOT NULL,
            day DATE NOT NULL,
            count INT UNSIGNED NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            deleted_at DATETIME NULL,
            PRIMARY KEY (id),
            UNIQUE KEY guilds_cooperations_day (player_id, day),
            KEY guilds_cooperations_guild_day (guild_id, day),
            CONSTRAINT guilds_cooperations_guild FOREIGN KEY (guild_id) REFERENCES guilds (id) ON DELETE CASCADE,
            CONSTRAINT guilds_cooperations_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE
        ) ${TABLE}`);
        if (!(await this.has(q, 'guilds', 'focus_skill')))
            await q.query(`ALTER TABLE guilds ADD COLUMN focus_skill VARCHAR(24) NULL DEFAULT 'expansion' AFTER xp`);
        if (!(await this.has(q, 'players', 'crests')))
            await q.query('ALTER TABLE players ADD COLUMN crests INT UNSIGNED NOT NULL DEFAULT 0 AFTER stardust');
    }

    /** Drop them. */
    async down(q: QueryRunner): Promise<void> {
        await q.query('ALTER TABLE players DROP COLUMN crests');
        await q.query('ALTER TABLE guilds DROP COLUMN focus_skill');
        await q.query('DROP TABLE IF EXISTS guilds_cooperations');
        await q.query('DROP TABLE IF EXISTS guilds_skills');
    }
}
