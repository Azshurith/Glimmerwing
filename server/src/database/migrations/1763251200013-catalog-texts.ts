import type { MigrationInterface, QueryRunner } from 'typeorm';

/** The new columns: [table, column, its definition]. */
const COLUMNS: [string, string, string][] = [
    ['characters', 'blurb', "VARCHAR(300) NOT NULL DEFAULT ''"],
    ['characters', 'charge_name', "VARCHAR(40) NOT NULL DEFAULT ''"],
    ['characters', 'bomb_name', "VARCHAR(40) NOT NULL DEFAULT ''"],
    ['characters', 'guardian_name', "VARCHAR(40) NOT NULL DEFAULT ''"],
    ['characters', 'extra_name', "VARCHAR(40) NOT NULL DEFAULT ''"],
    ['characters', 'shot_text', "VARCHAR(200) NOT NULL DEFAULT ''"],
    ['characters', 'bomb_text', "VARCHAR(200) NOT NULL DEFAULT ''"],
    ['characters', 'speed', 'DECIMAL(5,3) NULL'],
    ['characters', 'burst', 'DECIMAL(5,3) NULL'],
    ['characters', 'charge_time', 'DECIMAL(5,3) NULL'],
    ['characters', 'hitbox', 'DECIMAL(5,3) NULL'],
    ['characters', 'fever_time', 'DECIMAL(5,3) NULL'],
    ['characters', 'counter_boost', 'TINYINT UNSIGNED NULL'],
    ['maps', 'blurb', "VARCHAR(300) NOT NULL DEFAULT ''"],
    ['types_modes', 'description', "VARCHAR(80) NOT NULL DEFAULT ''"],
];

/**
 * The catalog's texts and stats, so the game shows what the database says: a fairy's blurb, the names of her charge
 * shot, bomb, guardian and Extra Attack, her own words for her shot and bomb, and her stats (speed, burst, charge
 * time, hitbox, Fever time, counter boost); a stage's blurb; a mode's line under its name. The seed fills them from
 * the game's own data where they're empty (a stat NULL, a text ''), and Online's name becomes "Online Play".
 */
export class CatalogTexts1763251200013 implements MigrationInterface {
    name = 'CatalogTexts1763251200013';

    /** Whether `table` has `column` already (an earlier try at this migration may have added it). */
    private async has(q: QueryRunner, table: string, column: string): Promise<boolean> {
        const [row] = (await q.query(
            `SELECT COUNT(*) AS n FROM information_schema.columns
             WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
            [table, column],
        )) as { n: number | string }[];
        return Number(row.n) > 0;
    }

    /** Add the columns. */
    async up(q: QueryRunner): Promise<void> {
        for (const [table, column, def] of COLUMNS)
            if (!(await this.has(q, table, column)))
                await q.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${def} AFTER name`);
        await q.query("UPDATE types_modes SET name = 'Online Play' WHERE code = 'online' AND name = 'Online'");
    }

    /** Take them away again. */
    async down(q: QueryRunner): Promise<void> {
        for (const [table, column] of [...COLUMNS].reverse())
            if (await this.has(q, table, column)) await q.query(`ALTER TABLE ${table} DROP COLUMN ${column}`);
        await q.query("UPDATE types_modes SET name = 'Online' WHERE code = 'online' AND name = 'Online Play'");
    }
}
