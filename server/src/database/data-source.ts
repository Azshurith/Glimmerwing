import { DataSource } from 'typeorm';
import { seedArt } from '@server/art-seed';
import { seedCatalog } from '@server/catalog-seed';
import {
    ChannelType,
    Character,
    GameMap,
    ModeType,
    Monster,
    QuestRow,
    RoleType,
    SkillRequirementRow,
    SkillRow,
} from './entities/catalog';
import { ChatRow } from './entities/chat';
import { EndlessRun } from './entities/endless-run';
import { FriendRow, GiftRow } from './entities/friend';
import {
    GuildBannerRow,
    GuildCooperationRow,
    GuildGiftRow,
    GuildMemberRow,
    GuildQuestRow,
    GuildRequestRow,
    GuildRow,
    GuildSkillRow,
} from './entities/guild';
import { MatchRow } from './entities/match';
import { Player } from './entities/player';
import { ProgressRow } from './entities/progress';
import { ReplayRow } from './entities/replay';
import { SettingsRow } from './entities/settings';
import { Initial1763251200000 } from './migrations/1763251200000-initial';
import { CatalogAndTimestamps1763251200001 } from './migrations/1763251200001-catalog-and-timestamps';
import { IntegerIdsAndPlayerTables1763251200002 } from './migrations/1763251200002-integer-ids-and-player-tables';
import { ModeSwitch1763251200003 } from './migrations/1763251200003-mode-switch';
import { Art1763251200004 } from './migrations/1763251200004-art';
import { RenameStella1763251200005 } from './migrations/1763251200005-rename-stella';
import { HistoryReplays1763251200006 } from './migrations/1763251200006-history-replays';
import { Chat1763251200007 } from './migrations/1763251200007-chat';
import { ChatChannels1763251200008 } from './migrations/1763251200008-chat-channels';
import { Friends1763251200009 } from './migrations/1763251200009-friends';
import { Guilds1763251200010 } from './migrations/1763251200010-guilds';
import { GuildSkills1763251200011 } from './migrations/1763251200011-guild-skills';
import { GuildCatalogs1763251200012 } from './migrations/1763251200012-guild-catalogs';
import { seedGuildCatalog } from '@server/catalog-guild-seed';

/** Every table's entity. */
export const ENTITIES = [
    ChatRow,
    FriendRow,
    GiftRow,
    GuildRow,
    GuildMemberRow,
    GuildRequestRow,
    GuildGiftRow,
    GuildQuestRow,
    GuildSkillRow,
    GuildCooperationRow,
    GuildBannerRow,
    Player,
    ProgressRow,
    SettingsRow,
    MatchRow,
    EndlessRun,
    ReplayRow,
    Character,
    GameMap,
    ModeType,
    ChannelType,
    Monster,
    RoleType,
    SkillRow,
    SkillRequirementRow,
    QuestRow,
];

/**
 * The connection to MariaDB, from the DB_* environment. The schema is the migrations' (in order, each run once and
 * recorded in the migrations table); the entities only read and write it, they never change it.
 */
export function dataSource(env: NodeJS.ProcessEnv = process.env): DataSource {
    return new DataSource({
        type: 'mariadb',
        host: env.DB_HOST,
        port: Number(env.DB_PORT) || 3306,
        username: env.DB_USERNAME,
        password: env.DB_PASSWORD,
        database: env.DB_DATABASE,
        charset: 'utf8mb4',
        poolSize: Number(env.DB_POOL) || 8,
        entities: ENTITIES,
        migrations: [
            Initial1763251200000,
            CatalogAndTimestamps1763251200001,
            IntegerIdsAndPlayerTables1763251200002,
            ModeSwitch1763251200003,
            Art1763251200004,
            RenameStella1763251200005,
            HistoryReplays1763251200006,
            Chat1763251200007,
            ChatChannels1763251200008,
            Friends1763251200009,
            Guilds1763251200010,
            GuildSkills1763251200011,
            GuildCatalogs1763251200012,
        ],
        migrationsTableName: 'migrations',
        synchronize: false,
        logging: ['error', 'migration'],
    });
}

/** Wait for `ms` milliseconds. */
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * Connect (the database may still be starting when the server does: docker compose starts both, so it's tried
 * for a minute), then run any migrations not yet run and add the catalog rows the game has (a fairy or map added to
 * the game since).
 */
export async function openDatabase(env: NodeJS.ProcessEnv = process.env): Promise<DataSource> {
    let db: DataSource;
    for (let tries = 1; ; tries++) {
        db = dataSource(env);
        try {
            await db.initialize();
            break;
        } catch (e) {
            if (tries >= 30) throw e;
            console.warn(`Database not ready (${(e as Error).message}), retrying…`);
            await sleep(2000);
        }
    }
    const ran = await db.runMigrations({ transaction: 'each' });
    for (const m of ran) console.warn(`Migrated: ${m.name}`);
    await seedCatalog(db);
    await seedGuildCatalog(db);
    await seedArt(db);
    return db;
}
