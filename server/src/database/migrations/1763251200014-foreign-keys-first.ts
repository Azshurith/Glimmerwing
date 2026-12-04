import type { MigrationInterface, QueryRunner } from 'typeorm';
import type { ColumnInfo } from '@server/interfaces';

/**
 * Each table's foreign keys, in the order they stand right after its `id`. A column a table hasn't got is passed
 * over. New tables follow the same rule: `id`, then the foreign keys, then everything else.
 */
const ORDER: [string, string[]][] = [
    ['guilds', ['leader_id', 'focus_skill_id']],
    ['guilds_banners', ['guild_id']],
    ['guilds_members', ['guild_id', 'player_id', 'role_id']],
    ['guilds_requests', ['guild_id', 'player_id']],
    ['guilds_gifts', ['guild_id', 'player_id']],
    ['guilds_skills', ['guild_id', 'skill_id']],
    ['guilds_cooperations', ['guild_id', 'player_id']],
    ['guilds_quests', ['guild_id', 'quest_id']],
    ['players_friends', ['player_id', 'friend_id']],
    ['players_gifts', ['player_id', 'to_player_id']],
    ['players_matches', ['player_id', 'mode_id', 'map_id', 'fairy_id', 'rival_fairy_id', 'replay_id']],
    ['players_replays', ['player_id', 'mode_id', 'map_id']],
    ['players_runs', ['player_id', 'fairy_id', 'map_id', 'replay_id']],
    ['players_messages', ['channel_id', 'player_id', 'to_player_id', 'guild_id']],
    ['skills_requirements', ['skill_id', 'requires_skill_id']],
    ['monsters', ['map_id']],
];

/**
 * Every table's foreign keys move up to stand right after its `id`, so a row reads id, what it points at, then what
 * it holds. Only the order of the columns changes: each keeps its type, default and keys.
 */
export class ForeignKeysFirst1763251200014 implements MigrationInterface {
    name = 'ForeignKeysFirst1763251200014';

    /** Move each table's foreign keys up after its id. */
    async up(q: QueryRunner): Promise<void> {
        await q.query('SET FOREIGN_KEY_CHECKS = 0');
        try {
            for (const [table, keys] of ORDER) {
                const cols = (await q.query(
                    `SELECT COLUMN_NAME AS name, COLUMN_TYPE AS type, IS_NULLABLE AS nullable,
                        COLUMN_DEFAULT AS dflt, EXTRA AS extra, COLUMN_COMMENT AS comment
                     FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ?`,
                    [table],
                )) as ColumnInfo[];
                const by = new Map(cols.map(c => [c.name, c]));
                if (!by.has('id')) continue;
                let after = 'id';
                for (const key of keys) {
                    const c = by.get(key);
                    if (!c) continue;
                    await q.query(`ALTER TABLE ${table} MODIFY COLUMN ${key} ${definition(c)} AFTER ${after}`);
                    after = key;
                }
            }
        } finally {
            await q.query('SET FOREIGN_KEY_CHECKS = 1');
        }
    }

    /** Nothing to undo: the columns' order is all that changed, and nothing reads it. */
    down(): Promise<void> {
        return Promise.resolve();
    }
}

/** A column's definition as MODIFY COLUMN takes it, from what information_schema says of it. */
function definition(c: ColumnInfo): string {
    const parts = [c.type, c.nullable === 'YES' ? 'NULL' : 'NOT NULL'];
    // MariaDB gives a default as written: a quoted string, a number, NULL or an expression such as current_timestamp().
    if (c.dflt !== null && !(c.dflt === 'NULL' && c.nullable === 'YES')) parts.push(`DEFAULT ${c.dflt}`);
    if (c.extra) parts.push(c.extra.replace(/DEFAULT_GENERATED/i, '').trim());
    if (c.comment) parts.push(`COMMENT '${c.comment.replace(/'/g, "''")}'`);
    return parts.filter(Boolean).join(' ');
}
