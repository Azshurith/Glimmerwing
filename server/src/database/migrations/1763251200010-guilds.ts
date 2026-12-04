import type { MigrationInterface, QueryRunner } from 'typeorm';

const TABLE = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

/**
 * Guilds. `guilds` holds each guild: its name and tag (both unique among the living; a disbanded guild's are
 * set aside), motto, notice, leader, banner (JSON: shape, emblem, frame, pattern, colour), whether anyone may join
 * at once, and its XP. `guilds_members` is one row per player ever in a guild (reused when they join another),
 * with their role and the XP they've brought; `guilds_requests` the requests to join; `guilds_gifts` each member's
 * daily gift; `guilds_quests` the weekly quests a guild has finished. Guild chat is chat messages on a new 'guild'
 * channel, addressed by `players_messages.guild_id`.
 */
export class Guilds1763251200010 implements MigrationInterface {
    name = 'Guilds1763251200010';

    /** Make the tables, the chat column and the channel. */
    async up(q: QueryRunner): Promise<void> {
        await q.query(`CREATE TABLE IF NOT EXISTS guilds (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            name VARCHAR(32) NOT NULL,
            tag VARCHAR(12) NOT NULL,
            motto VARCHAR(60) NOT NULL DEFAULT '',
            notice VARCHAR(300) NOT NULL DEFAULT '',
            leader_id INT UNSIGNED NOT NULL,
            banner LONGTEXT NOT NULL CHECK (JSON_VALID(banner)),
            is_open TINYINT(1) NOT NULL DEFAULT 1,
            xp BIGINT UNSIGNED NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            deleted_at DATETIME NULL,
            PRIMARY KEY (id),
            UNIQUE KEY guilds_name (name),
            UNIQUE KEY guilds_tag (tag),
            CONSTRAINT guilds_leader FOREIGN KEY (leader_id) REFERENCES players (id) ON DELETE CASCADE
        ) ${TABLE}`);
        await q.query(`CREATE TABLE IF NOT EXISTS guilds_members (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            guild_id INT UNSIGNED NOT NULL,
            player_id INT UNSIGNED NOT NULL,
            role ENUM('leader', 'officer', 'member') NOT NULL DEFAULT 'member',
            contributed BIGINT UNSIGNED NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            deleted_at DATETIME NULL,
            PRIMARY KEY (id),
            UNIQUE KEY guilds_members_player (player_id),
            KEY guilds_members_guild (guild_id),
            CONSTRAINT guilds_members_guild FOREIGN KEY (guild_id) REFERENCES guilds (id) ON DELETE CASCADE,
            CONSTRAINT guilds_members_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE
        ) ${TABLE}`);
        await q.query(`CREATE TABLE IF NOT EXISTS guilds_requests (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            guild_id INT UNSIGNED NOT NULL,
            player_id INT UNSIGNED NOT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            deleted_at DATETIME NULL,
            PRIMARY KEY (id),
            UNIQUE KEY guilds_requests_pair (guild_id, player_id),
            KEY guilds_requests_player (player_id),
            CONSTRAINT guilds_requests_guild FOREIGN KEY (guild_id) REFERENCES guilds (id) ON DELETE CASCADE,
            CONSTRAINT guilds_requests_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE
        ) ${TABLE}`);
        await q.query(`CREATE TABLE IF NOT EXISTS guilds_gifts (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            guild_id INT UNSIGNED NOT NULL,
            player_id INT UNSIGNED NOT NULL,
            day DATE NOT NULL,
            stardust INT UNSIGNED NOT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            deleted_at DATETIME NULL,
            PRIMARY KEY (id),
            UNIQUE KEY guilds_gifts_day (player_id, day),
            CONSTRAINT guilds_gifts_guild FOREIGN KEY (guild_id) REFERENCES guilds (id) ON DELETE CASCADE,
            CONSTRAINT guilds_gifts_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE
        ) ${TABLE}`);
        await q.query(`CREATE TABLE IF NOT EXISTS guilds_quests (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            guild_id INT UNSIGNED NOT NULL,
            week DATE NOT NULL,
            code VARCHAR(16) NOT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            deleted_at DATETIME NULL,
            PRIMARY KEY (id),
            UNIQUE KEY guilds_quests_done (guild_id, week, code),
            CONSTRAINT guilds_quests_guild FOREIGN KEY (guild_id) REFERENCES guilds (id) ON DELETE CASCADE
        ) ${TABLE}`);
        // The index and the foreign key need names of their own: MariaDB gives the foreign key its own index, named
        // after the constraint, as the chat index doesn't start with guild_id. Skipped if an earlier try added it.
        const [had] = (await q.query(
            `SELECT COUNT(*) AS n FROM information_schema.columns
             WHERE table_schema = DATABASE() AND table_name = 'players_messages' AND column_name = 'guild_id'`,
        )) as { n: number | string }[];
        if (!Number(had.n))
            await q.query(
                'ALTER TABLE players_messages ADD COLUMN guild_id INT UNSIGNED NULL AFTER to_player_id, ' +
                    'ADD KEY players_messages_guild_chat (channel_id, guild_id, id), ' +
                    'ADD CONSTRAINT players_messages_guild FOREIGN KEY (guild_id) REFERENCES guilds (id) ON DELETE CASCADE',
            );
        await q.query(`INSERT IGNORE INTO types_channels (code, name) VALUES ('guild', 'Guild')`);
    }

    /** Drop them. */
    async down(q: QueryRunner): Promise<void> {
        await q.query(
            'DELETE m FROM players_messages m JOIN types_channels c ON c.id = m.channel_id WHERE c.code = ?',
            ['guild'],
        );
        await q.query(`DELETE FROM types_channels WHERE code = 'guild'`);
        await q.query(
            'ALTER TABLE players_messages DROP FOREIGN KEY players_messages_guild, ' +
                'DROP KEY players_messages_guild_chat, DROP COLUMN guild_id',
        );
        for (const t of ['guilds_quests', 'guilds_gifts', 'guilds_requests', 'guilds_members', 'guilds'])
            await q.query(`DROP TABLE IF EXISTS ${t}`);
    }
}
