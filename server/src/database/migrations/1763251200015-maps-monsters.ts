import type { MigrationInterface, QueryRunner } from 'typeorm';

const TABLE = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

/**
 * Monsters become reusable: `monsters` keeps one row per kind (its `code`, 'slime', 'bat', and a name), and the new
 * `maps_monsters` says which kinds a map's sheet holds (`map_id`, `monster_id`), what each is called there ("Cave
 * Slime"), what it plays in a formation (`role`) and its row on the sheet (`sheet_row`). Each map's monsters move
 * across as they were, then the kinds found on more than one map are kept once.
 */
export class MapsMonsters1763251200015 implements MigrationInterface {
    name = 'MapsMonsters1763251200015';

    /** Whether `table` has `column` (an earlier try at this migration may have gone part of the way). */
    private async has(q: QueryRunner, table: string, column: string): Promise<boolean> {
        const [row] = (await q.query(
            `SELECT COUNT(*) AS n FROM information_schema.columns
             WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
            [table, column],
        )) as { n: number | string }[];
        return Number(row.n) > 0;
    }

    /** Whether `table` has the index or key called `name`. */
    private async hasIndex(q: QueryRunner, table: string, name: string): Promise<boolean> {
        const [row] = (await q.query(
            `SELECT COUNT(*) AS n FROM information_schema.statistics
             WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?`,
            [table, name],
        )) as { n: number | string }[];
        return Number(row.n) > 0;
    }

    /** Whether `table` has the foreign key called `name` (its index can outlive it, so that's no sign). */
    private async hasForeignKey(q: QueryRunner, table: string, name: string): Promise<boolean> {
        const [row] = (await q.query(
            `SELECT COUNT(*) AS n FROM information_schema.table_constraints
             WHERE table_schema = DATABASE() AND table_name = ? AND constraint_name = ?
               AND constraint_type = 'FOREIGN KEY'`,
            [table, name],
        )) as { n: number | string }[];
        return Number(row.n) > 0;
    }

    /** Make maps_monsters, move each map's monsters into it, and keep each kind once in monsters. */
    async up(q: QueryRunner): Promise<void> {
        await q.query(`CREATE TABLE IF NOT EXISTS maps_monsters (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            map_id INT UNSIGNED NOT NULL,
            monster_id INT UNSIGNED NOT NULL,
            name VARCHAR(32) NOT NULL,
            role ENUM('plain', 'big', 'shelled', 'spinner') NOT NULL,
            sheet_row TINYINT UNSIGNED NOT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            deleted_at DATETIME NULL,
            PRIMARY KEY (id),
            UNIQUE KEY maps_monsters_pair (map_id, monster_id),
            CONSTRAINT maps_monsters_map FOREIGN KEY (map_id) REFERENCES maps (id) ON UPDATE CASCADE ON DELETE CASCADE,
            CONSTRAINT maps_monsters_monster FOREIGN KEY (monster_id) REFERENCES monsters (id)
                ON UPDATE CASCADE ON DELETE CASCADE
        ) ${TABLE}`);
        // Each step checks what's there first, so a try that stopped part of the way (MariaDB can't take back a
        // change to a table) picks up where it left off.
        if (
            (await this.has(q, 'monsters', 'map_id')) &&
            (await this.has(q, 'monsters', 'role')) &&
            (await this.has(q, 'monsters', 'sheet_row'))
        ) {
            // Each map's monster, pointing at the first row of its kind (the one that stays).
            await q.query(`INSERT IGNORE INTO maps_monsters
                    (map_id, monster_id, name, role, sheet_row, created_at, updated_at, deleted_at)
                SELECT m.map_id, k.id, m.name, m.role, m.sheet_row, m.created_at, m.updated_at, m.deleted_at
                FROM monsters m JOIN (SELECT code, MIN(id) AS id FROM monsters GROUP BY code) k ON k.code = m.code`);
        }
        await q.query(`DELETE FROM monsters WHERE id NOT IN (
            SELECT id FROM (SELECT MIN(id) AS id FROM monsters GROUP BY code) k)`);
        if (await this.hasForeignKey(q, 'monsters', 'monsters_map'))
            await q.query('ALTER TABLE monsters DROP FOREIGN KEY monsters_map');
        for (const index of ['monsters_map', 'monsters_map_code'])
            if (await this.hasIndex(q, 'monsters', index)) await q.query(`ALTER TABLE monsters DROP INDEX ${index}`);
        for (const column of ['map_id', 'role', 'sheet_row'])
            if (await this.has(q, 'monsters', column)) await q.query(`ALTER TABLE monsters DROP COLUMN ${column}`);
        // A kind's own name, whatever it's called on each map.
        await q.query('UPDATE monsters SET name = CONCAT(UPPER(LEFT(code, 1)), SUBSTRING(code, 2))');
        if (!(await this.hasIndex(q, 'monsters', 'monsters_code')))
            await q.query('ALTER TABLE monsters ADD UNIQUE KEY monsters_code (code)');
    }

    /** Put each map's monsters back in monsters, one row per map and kind. */
    async down(q: QueryRunner): Promise<void> {
        if (await this.has(q, 'monsters', 'map_id')) return;
        await q.query('ALTER TABLE monsters DROP INDEX monsters_code');
        await q.query(`ALTER TABLE monsters
            ADD COLUMN map_id INT UNSIGNED NULL AFTER id,
            ADD COLUMN role ENUM('plain', 'big', 'shelled', 'spinner') NULL AFTER name,
            ADD COLUMN sheet_row TINYINT UNSIGNED NULL AFTER role`);
        await q.query(`INSERT INTO monsters (map_id, code, name, role, sheet_row, created_at, updated_at, deleted_at)
            SELECT x.map_id, k.code, x.name, x.role, x.sheet_row, x.created_at, x.updated_at, x.deleted_at
            FROM maps_monsters x JOIN monsters k ON k.id = x.monster_id`);
        await q.query('DELETE FROM monsters WHERE map_id IS NULL');
        await q.query(`ALTER TABLE monsters MODIFY map_id INT UNSIGNED NOT NULL,
            MODIFY role ENUM('plain', 'big', 'shelled', 'spinner') NOT NULL, MODIFY sheet_row TINYINT UNSIGNED NOT NULL,
            ADD UNIQUE KEY monsters_map_code (map_id, code),
            ADD CONSTRAINT monsters_map FOREIGN KEY (map_id) REFERENCES maps (id) ON UPDATE CASCADE ON DELETE CASCADE`);
        await q.query('DROP TABLE IF EXISTS maps_monsters');
    }
}
