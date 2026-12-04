import { DataSource } from 'typeorm';
import { seedArt } from '@server/database/seed/ArtSeed';
import { seedCatalog } from '@server/database/seed/CatalogSeed';
import {
    ChannelType,
    Character,
    CharacterSkill,
    CharacterStat,
    GameMap,
    ModeType,
    MapMonster,
    Monster,
    QuestRow,
    QuestType,
    RoleType,
    SkillRequirementRow,
    SkillRow,
    SkillType,
    StatType,
} from '@server/database/entities/Catalog';
import { PlayerQuestRow } from '@server/database/entities/PlayerQuest';
import { ChatRow } from '@server/database/entities/Chat';
import { EndlessRun } from '@server/database/entities/EndlessRun';
import { FriendRow, GiftRow } from '@server/database/entities/Friend';
import {
    GuildBannerRow,
    GuildCooperationRow,
    GuildGiftRow,
    GuildMemberRow,
    GuildQuestRow,
    GuildRequestRow,
    GuildRow,
    GuildSkillRow,
} from '@server/database/entities/Guild';
import { MatchRow } from '@server/database/entities/Match';
import { Player } from '@server/database/entities/Player';
import { ProgressRow } from '@server/database/entities/Progress';
import { ReplayRow } from '@server/database/entities/Replay';
import { SettingsRow } from '@server/database/entities/Settings';
import { Initial1763251200000 } from '@server/database/migrations/1763251200000-initial';
import { CatalogAndTimestamps1763251200001 } from '@server/database/migrations/1763251200001-catalog-and-timestamps';
import { IntegerIdsAndPlayerTables1763251200002 } from '@server/database/migrations/1763251200002-integer-ids-and-player-tables';
import { ModeSwitch1763251200003 } from '@server/database/migrations/1763251200003-mode-switch';
import { Art1763251200004 } from '@server/database/migrations/1763251200004-art';
import { RenameStella1763251200005 } from '@server/database/migrations/1763251200005-rename-stella';
import { HistoryReplays1763251200006 } from '@server/database/migrations/1763251200006-history-replays';
import { Chat1763251200007 } from '@server/database/migrations/1763251200007-chat';
import { ChatChannels1763251200008 } from '@server/database/migrations/1763251200008-chat-channels';
import { Friends1763251200009 } from '@server/database/migrations/1763251200009-friends';
import { Guilds1763251200010 } from '@server/database/migrations/1763251200010-guilds';
import { GuildSkills1763251200011 } from '@server/database/migrations/1763251200011-guild-skills';
import { GuildCatalogs1763251200012 } from '@server/database/migrations/1763251200012-guild-catalogs';
import { CatalogTexts1763251200013 } from '@server/database/migrations/1763251200013-catalog-texts';
import { ForeignKeysFirst1763251200014 } from '@server/database/migrations/1763251200014-foreign-keys-first';
import { MapsMonsters1763251200015 } from '@server/database/migrations/1763251200015-maps-monsters';
import { TypesCatalogs1763251200016 } from '@server/database/migrations/1763251200016-types-catalogs';
import { seedGuildCatalog } from '@server/database/seed/GuildCatalogSeed';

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
    MapMonster,
    Monster,
    RoleType,
    SkillRow,
    SkillRequirementRow,
    QuestRow,
    SkillType,
    QuestType,
    StatType,
    CharacterSkill,
    CharacterStat,
    PlayerQuestRow,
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
            CatalogTexts1763251200013,
            ForeignKeysFirst1763251200014,
            MapsMonsters1763251200015,
            TypesCatalogs1763251200016,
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
    await seedCatalog(db.manager);
    await seedGuildCatalog(db.manager);
    await seedArt(db.manager);
    return db;
}
