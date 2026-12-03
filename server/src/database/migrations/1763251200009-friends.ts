import type { MigrationInterface, QueryRunner } from 'typeorm';

const TABLE = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

/**
 * Friends. `players_friends` holds one row per player and someone they've dealt with, by status: 'pending' (a
 * request the player sent, waiting on the other), 'accepted' (friends: a row each way) or 'blocked' (the player
 * blocked them). `players_gifts` keeps the gifts friends send each other, one a day per friend, and players gain
 * `stardust`, what gifts are worth. Private messages between friends are chat messages on a new 'direct' channel,
 * addressed by `players_messages.to_player_id`.
 */
export class Friends1763251200009 implements MigrationInterface {
    name = 'Friends1763251200009';

    /** Make the tables and columns, and the direct-message channel. */
    async up(q: QueryRunner): Promise<void> {
        await q.query(`CREATE TABLE IF NOT EXISTS players_friends (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            player_id INT UNSIGNED NOT NULL,
            friend_id INT UNSIGNED NOT NULL,
            status ENUM('pending', 'accepted', 'blocked') NOT NULL,
            is_favorite TINYINT(1) NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            deleted_at DATETIME NULL,
            PRIMARY KEY (id),
            UNIQUE KEY players_friends_pair (player_id, friend_id),
            KEY players_friends_friend (friend_id, status),
            CONSTRAINT players_friends_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE,
            CONSTRAINT players_friends_friend FOREIGN KEY (friend_id) REFERENCES players (id) ON DELETE CASCADE
        ) ${TABLE}`);
        await q.query(`CREATE TABLE IF NOT EXISTS players_gifts (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            player_id INT UNSIGNED NOT NULL,
            to_player_id INT UNSIGNED NOT NULL,
            day DATE NOT NULL,
            stardust INT UNSIGNED NOT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            deleted_at DATETIME NULL,
            PRIMARY KEY (id),
            UNIQUE KEY players_gifts_day (player_id, to_player_id, day),
            KEY players_gifts_to (to_player_id, day),
            CONSTRAINT players_gifts_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE,
            CONSTRAINT players_gifts_to FOREIGN KEY (to_player_id) REFERENCES players (id) ON DELETE CASCADE
        ) ${TABLE}`);
        await q.query('ALTER TABLE players ADD COLUMN stardust INT UNSIGNED NOT NULL DEFAULT 0 AFTER chat_bubble');
        await q.query(
            'ALTER TABLE players_messages ADD COLUMN to_player_id INT UNSIGNED NULL AFTER player_id, ' +
                'ADD KEY players_messages_direct (channel_id, to_player_id, id), ' +
                'ADD CONSTRAINT players_messages_to FOREIGN KEY (to_player_id) REFERENCES players (id) ' +
                'ON DELETE CASCADE',
        );
        await q.query(`INSERT IGNORE INTO types_channels (code, name) VALUES ('direct', 'Friends')`);
    }

    /** Drop them. */
    async down(q: QueryRunner): Promise<void> {
        await q.query(
            'DELETE m FROM players_messages m JOIN types_channels c ON c.id = m.channel_id WHERE c.code = ?',
            ['direct'],
        );
        await q.query(`DELETE FROM types_channels WHERE code = 'direct'`);
        await q.query(
            'ALTER TABLE players_messages DROP FOREIGN KEY players_messages_to, ' +
                'DROP KEY players_messages_direct, DROP COLUMN to_player_id',
        );
        await q.query('ALTER TABLE players DROP COLUMN stardust');
        await q.query('DROP TABLE IF EXISTS players_gifts');
        await q.query('DROP TABLE IF EXISTS players_friends');
    }
}
