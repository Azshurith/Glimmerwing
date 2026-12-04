// The catalog: the fairies, maps and modes in the characters, maps and types_modes tables, each numbered by the
// database and known to the game by its `code`; the chat channels and guild roles; and the guilds' skills (skills,
// skills_requirements) and weekly quests (quests), whose rows the guild rules read as they are. The server reads
// them at start and again every little while, so switching a fairy, map, mode, skill or quest off (is_enabled = 0,
// or soft-deleting the row, e.g. in phpMyAdmin), changing a skill or quest, or changing art takes effect without a
// restart. Without a database nothing is off, nothing is numbered and there's no art (the game draws its own).
import { IsNull, Not } from 'typeorm';
import type { DataSource } from 'typeorm';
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
import { STAT_KEYS } from '@server/helper/FairyRows';
import type { CatalogRow, CatalogTable, FairyRows } from '@server/interfaces';
import { useCatalogTexts } from '@/data/catalog-texts';
import { bundledStats, cleanStats } from '@/data/characters';
import { GUILD_SKILLS, guildSkill } from '@/data/guild-skills';
import { GUILD_QUESTS } from '@/data/guilds';
import type {
    CatalogArt,
    CatalogFairy,
    CatalogResponse,
    FairyStats,
    GuildQuestDef,
    GuildSkillCode,
    GuildSkillDef,
    GuildRole,
} from '@/types';

/** How often the catalog is read again (ms). */
const REFRESH_MS = 15_000;

/** An empty table. */
const empty = (): CatalogTable => ({ ids: new Map(), codes: new Map(), off: new Set() });

/** A catalog table as read: every row, deleted ones too. */
function tableOf(rows: CatalogRow[]): CatalogTable {
    const t = empty();
    for (const r of rows) {
        t.ids.set(r.code, r.id);
        t.codes.set(r.id, r.code);
        if (!r.isEnabled || r.deletedAt) t.off.add(r.code);
    }
    return t;
}

/** The catalog's texts and stats as GET /api/catalog sends them, from its rows (a stat not filled yet is left out). */
function textsOf(
    cs: Character[],
    ms: GameMap[],
    ts: ModeType[],
    rows: FairyRows,
): Pick<CatalogResponse, 'fairies' | 'maps' | 'modes'> {
    const fairies: Record<string, CatalogFairy> = {};
    for (const c of cs) {
        /** Her name and words for the skill `code` ('' for the usual, or one she has no row for). */
        const skill = (code: string) =>
            rows.skills.find(x => x.characterId === c.id && rows.skillCode.get(x.skillId) === code) ?? {
                name: '',
                description: '',
            };
        const own: Partial<Record<keyof FairyStats, number>> = {};
        for (const x of rows.stats) {
            const key = x.characterId === c.id ? STAT_KEYS[rows.statCode.get(x.statId) ?? ''] : undefined;
            if (key) own[key] = Number(x.value);
        }
        const stats = cleanStats(own);
        fairies[c.code] = {
            name: c.name,
            blurb: c.blurb,
            chargeName: skill('charge').name,
            bombName: skill('bomb').name,
            guardianName: skill('guardian').name,
            extraName: skill('extra').name,
            shotText: skill('shot').description,
            bombText: skill('bomb').description,
            stats: stats ?? bundledStats(c.code),
        };
    }
    return {
        fairies,
        maps: Object.fromEntries(ms.map(m => [m.code, { name: m.name, blurb: m.blurb }])),
        modes: Object.fromEntries(ts.map(t => [t.code, { name: t.name, description: t.description }])),
    };
}

/** A row's version: when it last changed (ms). */
const version = (r: CatalogRow) => new Date(r.updatedAt).getTime();

/** The catalog, as last read. */
export class CatalogController {
    private characters = empty();
    private maps = empty();
    private modes = empty();
    private channels = empty();
    private roles = empty();
    private skillTable = empty();
    private questTable = empty();
    private art: CatalogArt = { characters: {}, maps: {} };
    /** The fairies', maps' and modes' texts (and the fairies' stats), by code. */
    private texts: Pick<CatalogResponse, 'fairies' | 'maps' | 'modes'> = {};
    private skills: GuildSkillDef[] = GUILD_SKILLS;
    private quests: GuildQuestDef[] = GUILD_QUESTS;
    private timer: NodeJS.Timeout | null = null;

    constructor(private db: DataSource | null) {}

    /** Read the catalog again (a failed read keeps the last one). */
    async refresh(): Promise<void> {
        if (!this.db) return;
        const db = this.db;
        /** Every row of a catalog table, deleted ones too (they keep their code). */
        const every = { withDeleted: true, order: { id: 'ASC' } } as const;
        /** The ids of the rows whose sheet (never read here) is filled. */
        const ids = async (rows: Promise<{ id: number }[]>) => new Set((await rows).map(r => r.id));
        try {
            const [
                cs,
                ms,
                ts,
                chs,
                rs,
                ss,
                qs,
                placed,
                kinds,
                own,
                stats,
                skillTypes,
                questTypes,
                statTypes,
                sheets,
                monsterSheets,
            ] = await Promise.all([
                db.getRepository(Character).find(every),
                db.getRepository(GameMap).find(every),
                db.getRepository(ModeType).find(every),
                db.getRepository(ChannelType).find(every),
                db.getRepository(RoleType).find(every),
                db.getRepository(SkillRow).find(every),
                db.getRepository(QuestRow).find(every),
                db.getRepository(MapMonster).find({ order: { id: 'ASC' } }),
                db.getRepository(Monster).find(),
                db.getRepository(CharacterSkill).find(),
                db.getRepository(CharacterStat).find(),
                db.getRepository(SkillType).find(every),
                db.getRepository(QuestType).find(every),
                db.getRepository(StatType).find(),
                ids(
                    db.getRepository(Character).find({
                        select: { id: true },
                        where: { spriteSheet: Not(IsNull()) },
                        withDeleted: true,
                    }),
                ),
                ids(
                    db.getRepository(GameMap).find({
                        select: { id: true },
                        where: { monsterSheet: Not(IsNull()) },
                        withDeleted: true,
                    }),
                ),
            ]);
            this.characters = tableOf(cs);
            this.maps = tableOf(ms);
            this.modes = tableOf(ts);
            this.channels = tableOf(chs);
            this.roles = tableOf(rs);
            this.skillTable = tableOf(ss);
            this.questTable = tableOf(qs);
            const art: CatalogArt = { characters: {}, maps: {} };
            const kind = new Map(kinds.map(k => [k.id, k.code]));
            for (const c of cs)
                if (sheets.has(c.id) && c.spriteAtlas) art.characters[c.code] = { v: version(c), atlas: c.spriteAtlas };
            for (const m of ms) {
                if (!monsterSheets.has(m.id) || m.monsterCell == null) continue;
                art.maps[m.code] = {
                    v: version(m),
                    cell: m.monsterCell,
                    overlay: m.monsterOverlayRow ?? 0,
                    // Each monster on its sheet: its kind's code, what it's called on this map, its role and row.
                    monsters: placed.flatMap(x => {
                        const code = x.mapId === m.id ? kind.get(x.monsterId) : undefined;
                        return code ? [{ code, name: x.name, role: x.role, row: x.sheetRow }] : [];
                    }),
                };
            }
            this.art = art;
            /** The rows of the kind `code` (by their type_id into `types`). */
            const ofKind = <T extends { typeId: number }>(rows: T[], types: CatalogRow[], code: string) =>
                rows.filter(r => types.find(t => t.id === r.typeId)?.code === code);
            this.texts = textsOf(cs, ms, ts, {
                skills: own,
                skillCode: new Map(ofKind(ss, skillTypes, 'character').map(s => [s.id, s.code])),
                stats,
                statCode: new Map(statTypes.map(t => [t.id, t.code])),
            });
            // The server flies the database's stats too (online matches), and names things as it does.
            useCatalogTexts(this.texts);
            await this.readGuildCatalog(
                db,
                ofKind(ss, skillTypes, 'guild').filter(s => s.isEnabled && !s.deletedAt),
                ofKind(qs, questTypes, 'guild').filter(q => q.isEnabled && !q.deletedAt),
            );
        } catch (e) {
            console.error('Reading the catalog failed:', e);
        }
    }

    /** Read the guild skills (with what opens each) and the weekly quests switched on, as the guild rules use them. */
    private async readGuildCatalog(db: DataSource, ss: SkillRow[], qs: QuestRow[]): Promise<void> {
        const needs = await db.getRepository(SkillRequirementRow).find();
        ss.sort((a, b) => a.treeCol - b.treeCol || Number(a.treeRow) - Number(b.treeRow) || a.id - b.id);
        qs.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
        // Only skills the game knows how to apply (by code) count.
        this.skills = ss
            .filter(s => guildSkill(s.code))
            .map(s => ({
                code: s.code as GuildSkillCode,
                name: s.name,
                description: s.description,
                label: s.effectLabel,
                unit: s.effectUnit,
                base: Number(s.effectBase),
                step: Number(s.effectStep),
                max: Number(s.maxLevel),
                exp: Math.max(1, Number(s.baseExp)),
                col: Number(s.treeCol),
                row: Number(s.treeRow),
                needs: needs
                    .filter(r => r.skillId === s.id)
                    .map(r => ({ code: this.skillTable.codes.get(r.requiresSkillId) ?? '', level: Number(r.level) }))
                    .filter(r => guildSkill(r.code))
                    .map(r => ({ code: r.code as GuildSkillCode, level: r.level })),
            }));
        this.quests = qs
            .filter(q => GUILD_QUESTS.some(x => x.code === q.code))
            .map(q => ({
                code: q.code as GuildQuestDef['code'],
                name: q.name,
                target: Math.max(1, Number(q.target)),
                xp: Number(q.xp),
            }));
    }

    /** The guild skills switched on, as the catalog has them (the game's own without a database). */
    skillDefs(): GuildSkillDef[] {
        return this.skills;
    }

    /** The weekly guild quests switched on, as the catalog has them. */
    questDefs(): GuildQuestDef[] {
        return this.quests;
    }

    /** Keep reading it every little while. */
    watch(): void {
        this.timer ??= setInterval(() => void this.refresh(), REFRESH_MS);
        this.timer.unref();
    }

    /** Stop reading it. */
    stop(): void {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
    }

    /** Whether the fairy `code` can be flown. */
    fairyOn(code: string): boolean {
        return !this.characters.off.has(code);
    }

    /** Whether the map `code` can be played on. */
    mapOn(code: string): boolean {
        return !this.maps.off.has(code);
    }

    /** Whether the game mode `code` ('cpu', 'versus', 'endless', 'online') can be played. */
    modeOn(code: string): boolean {
        return !this.modes.off.has(code);
    }

    /** What's switched off, as GET /api/catalog answers (and the verifier is told). */
    off(): CatalogResponse {
        return {
            disabledCharacters: [...this.characters.off],
            disabledMaps: [...this.maps.off],
            disabledModes: [...this.modes.off],
            // The fairies' stats: a finished game must have flown with them to be counted.
            fairies: this.texts.fairies,
        };
    }

    /** What's switched off and the art the database keeps, as GET /api/catalog answers. */
    response(): CatalogResponse {
        return { ...this.off(), ...this.texts, art: this.art };
    }

    /** The characters row of the fairy `code`. */
    characterId(code: string): number {
        return idOf(this.characters, 'fairy', code);
    }

    /** The maps row of the map `code`. */
    mapId(code: string): number {
        return idOf(this.maps, 'map', code);
    }

    /** The types_modes row of the mode `code`. */
    modeId(code: string): number {
        return idOf(this.modes, 'mode', code);
    }

    /** The code of the fairy in characters row `id` ('' for one not in the catalog). */
    characterCode(id: number): string {
        return this.characters.codes.get(id) ?? '';
    }

    /** The code of the map in maps row `id`. */
    mapCode(id: number): string {
        return this.maps.codes.get(id) ?? '';
    }

    /** The code of the mode in types_modes row `id`. */
    modeCode(id: number): string {
        return this.modes.codes.get(id) ?? '';
    }

    /** The types_channels row of the chat channel `code`, if it's open (enabled and not deleted). */
    channelId(code: string): number | null {
        const id = this.channels.ids.get(code);
        return id === undefined || this.channels.off.has(code) ? null : id;
    }

    /** The types_roles row of the guild role `code`. */
    roleId(code: GuildRole): number {
        return idOf(this.roles, 'role', code);
    }

    /** The code of the guild role in types_roles row `id`. */
    roleCode(id: number): GuildRole {
        return (this.roles.codes.get(id) ?? 'member') as GuildRole;
    }

    /** The skills row of the guild skill `code`. */
    skillId(code: string): number {
        return idOf(this.skillTable, 'skill', code);
    }

    /** The code of the guild skill in skills row `id` ('' for one not in the catalog). */
    skillCode(id: number): string {
        return this.skillTable.codes.get(id) ?? '';
    }

    /** The quests row of the weekly quest `code`. */
    questId(code: string): number {
        return idOf(this.questTable, 'quest', code);
    }

    /** The place of the guild role in types_roles row `id`, highest first (for sorting members). */
    roleOrder(id: number): number {
        return ['leader', 'officer', 'member'].indexOf(this.roleCode(id));
    }
}

/** A code's id in a table, or an error naming what's missing (the catalog is filled from the game at start). */
function idOf(t: CatalogTable, what: string, code: string): number {
    const id = t.ids.get(code);
    if (id === undefined) throw new Error(`No ${what} "${code}" in the catalog`);
    return id;
}
