// The guild screen's state and what the keys and taps do on it (see guild-screen.ts for its pages). Everything it
// changes goes to the server through the account (Account.guildCall), which fetches the player's guild again after.
// The keyboard walks the parts the page marks as focusable (▲ ▼ ◀ ▶), Enter presses the one it's on, Tab steps
// through the pages; taps press whatever they land on.
import type { Account } from './account';
import type { Input } from '@/input/input';
import {
    DEFAULT_BANNER,
    BANNER_COLORS,
    BANNER_EMBLEMS,
    BANNER_FRAMES,
    BANNER_PATTERNS,
    BANNER_SHAPES,
    frameLevel,
} from '@/data/guilds';
import { guildField, guildHits, guildLines } from '@/render/screens/guild-screen';
import type {
    GuildBanner,
    GuildDetail,
    GuildListResponse,
    GuildPage,
    GuildSkillCode,
    GuildView,
    Layout,
} from '@/types';
import { COOP_EXP, GUILD_SKILLS, guildSkill } from '@/data/guild-skills';

/** The pages down the left for a member, a guildless player, and the banner builder's parts. */
const MEMBER_PAGES: GuildPage[] = ['home', 'members', 'skills', 'ranking', 'quests', 'benefits', 'settings'];
const MEMBER_NAV = ['HOME', 'MEMBERS', 'SKILLS', 'RANKING', 'QUESTS', 'BENEFITS', 'SETTINGS'];
const LONE_PAGES: GuildPage[] = ['home', 'list', 'create', 'asked'];
const LONE_NAV = ['GUILD HOME', 'GUILD LIST', 'CREATE GUILD', 'JOIN REQUESTS'];
const BUILDER_NAV = ['BANNER', 'EMBLEM', 'FRAME', 'PATTERN', 'COLOR'];

/** The builder's parts, in its sections' order, and how many choices each has. */
const PARTS: [keyof GuildBanner, number][] = [
    ['shape', BANNER_SHAPES.length],
    ['emblem', BANNER_EMBLEMS.length],
    ['frame', BANNER_FRAMES.length],
    ['pattern', BANNER_PATTERNS.length],
    ['color', BANNER_COLORS.length],
];

/** The guild list's filters and sorts: in words, and as the API takes them. */
const FILTERS: [string, string][] = [
    ['All Guilds', 'all'],
    ['Open to All', 'open'],
    ['Has Room', 'room'],
];
const SORTS: [string, string][] = [
    ['Guild Rank', 'rank'],
    ['Guild War', 'war'],
    ['Level', 'level'],
];

/** How often the player's guild is fetched again while the screen shows (ms), and how long news stays. */
const POLL = 20_000;
const NOTE_TIME = 4000;

/** Holding Cooperate: how long before it starts cooperating again by itself, and how often after that (ms). */
const HOLD_START = 450;
const HOLD_EVERY = 280;

/** The guild screen. */
export class GuildBoard {
    page: GuildPage = 'home';
    /** Where Esc goes back to from the banner builder or a guild looked at. */
    private from: GuildPage = 'home';
    private sub: 'members' | 'requests' = 'members';
    private start = 0;
    private focus = '';
    private menu: { line: number; index: number; confirm: number } | null = null;
    private fields: Record<string, string> = { search: '', name: '', tag: '', motto: '', notice: '' };
    private active = 'name';
    private editingNotice = false;
    private draft: GuildBanner = { ...DEFAULT_BANNER };
    private createBanner: GuildBanner = { ...DEFAULT_BANNER };
    private section = 0;
    private open = true;
    private list: GuildListResponse | null = null;
    private listPage = 1;
    private filter = 0;
    private sort = 0;
    private searchAt = 0;
    /** How many guilds a page of the list shows (as many lines as fit the screen). */
    private perPage = 6;
    private detail: GuildDetail | null = null;
    private note = '';
    private noteGood = true;
    private noteAt = 0;
    private confirm: string | null = null;
    private confirmAt = 0;
    private polledAt = 0;
    private busy = false;
    private wheel = 0;
    /** The skill whose window is open, and when Cooperate was pressed and held (and last cooperated by holding). */
    private skill: GuildSkillCode | null = null;
    private heldAt = 0;
    private heldLast = 0;

    /** Work through `account`; `ui` plays a menu sound; `chat` opens the chat panel on the Guild tab. */
    constructor(
        private account: Account,
        private ui: (s: 'tick' | 'ok') => void,
        private chat: () => void,
    ) {}

    /** The guild skills as the server's catalog has them (the bundled ones until it's said). */
    private get skillDefs() {
        const defs = this.mine?.skillDefs;
        return defs?.length ? defs : GUILD_SKILLS;
    }

    /** The player's guild, if they're in one. */
    private get mine() {
        return this.account.guild?.guild ?? null;
    }

    /** Show the screen on `page` (Home unless said), and fetch the player's guild. */
    show(page: GuildPage = 'home'): void {
        this.go(page);
        this.polledAt = performance.now();
        void this.account.refreshGuild();
    }

    /** Move to `page`: scrolled to the top, nothing open, and the page's own fetch started. */
    private go(page: GuildPage): void {
        if (page !== 'banner' && page !== 'view') this.from = page;
        this.page = page;
        this.start = 0;
        this.focus = '';
        this.menu = null;
        this.editingNotice = false;
        this.confirm = null;
        this.skill = null;
        if (page === 'ranking' || page === 'list') void this.fetchList();
        if (page === 'create') this.active = 'name';
        if (page === 'settings') this.fields.motto = this.mine?.motto ?? '';
    }

    /** Fetch the guild list's page for the search, filter and sort chosen. */
    private async fetchList(): Promise<void> {
        try {
            this.list = await this.account.guildList(
                this.fields.search.trim(),
                FILTERS[this.filter][1],
                SORTS[this.sort][1],
                this.listPage,
                this.perPage,
            );
        } catch (e) {
            this.say((e as Error).message, false);
        }
    }

    /** Look at guild `id` in full. */
    private async look(id: number): Promise<void> {
        this.detail = null;
        if (this.page !== 'view') this.from = this.page;
        this.page = 'view';
        this.focus = '';
        try {
            this.detail = await this.account.guildDetail(id);
        } catch (e) {
            this.say((e as Error).message, false);
            this.page = this.from;
        }
    }

    /** Say a line of news for a few seconds. */
    private say(text: string, good: boolean): void {
        this.note = text;
        this.noteGood = good;
        this.noteAt = performance.now();
    }

    /** Call the server (through the account), saying `news` on success or what went wrong. */
    private async call(method: string, path: string, body?: unknown, news?: string): Promise<boolean> {
        if (this.busy) return false;
        this.busy = true;
        try {
            await this.account.guildCall(method, path, body);
            if (news) this.say(news, true);
            this.ui('ok');
            return true;
        } catch (e) {
            this.say((e as Error).message, false);
            return false;
        } finally {
            this.busy = false;
        }
    }

    /** The pages down the left, and which of them is lit. */
    private navigation(): { nav: string[]; at: number } {
        if (this.page === 'banner') return { nav: BUILDER_NAV, at: this.section };
        const member = !!this.mine;
        const pages = member ? MEMBER_PAGES : LONE_PAGES;
        const page = this.page === 'view' ? this.from : this.page;
        return { nav: member ? MEMBER_NAV : LONE_NAV, at: Math.max(0, pages.indexOf(page)) };
    }

    /** The ⋯ menu's items for member `i` of the roster, by what the player may do to them. */
    private memberItems(i: number): { label: string; act: string; sure?: boolean }[] {
        const g = this.mine,
            p = g?.roster[i];
        if (!g || !p) return [];
        if (p.id === this.account.id) return [{ label: 'LEAVE GUILD', act: 'leave', sure: true }];
        if (g.role === 'leader')
            return [
                p.role === 'officer'
                    ? { label: 'MAKE MEMBER', act: 'demote' }
                    : { label: 'MAKE OFFICER', act: 'promote' },
                { label: 'MAKE LEADER', act: 'transfer', sure: true },
                { label: 'REMOVE', act: 'kick', sure: true },
            ];
        if (g.role === 'officer' && p.role === 'member') return [{ label: 'REMOVE', act: 'kick', sure: true }];
        return [];
    }

    /** What the screen draws. */
    view(touch: boolean, live: string | null): GuildView {
        if (this.note && performance.now() - this.noteAt > NOTE_TIME) this.note = '';
        if (this.confirm && performance.now() - this.confirmAt > 3000) this.confirm = null;
        const g = this.account.guild;
        const { nav, at } = this.navigation();
        const items = this.menu ? this.memberItems(this.menu.line) : [];
        let message = '';
        if (!g)
            message = this.account.guildFailed
                ? 'Guilds live on the game server.\nConnect to find or make one.'
                : 'Loading your guild…';
        return {
            touch,
            page: this.page,
            nav,
            navAt: at,
            mine: g?.guild ?? null,
            asked: g?.asked ?? [],
            list: this.list,
            filter: FILTERS[this.filter][0],
            sort: SORTS[this.sort][0],
            detail: this.detail,
            sub: this.sub,
            start: this.start,
            focus: this.focus,
            menu: this.menu
                ? {
                      line: this.menu.line,
                      items: items.map((it, i) =>
                          it.sure && this.menu!.confirm === i ? 'SURE? PRESS AGAIN' : it.label,
                      ),
                      index: this.menu.index,
                  }
                : null,
            fields: this.fields,
            live,
            editingNotice: this.editingNotice,
            draft: this.draft,
            section: this.section,
            open: this.open,
            stardust: this.account.friends?.stardust ?? 0,
            note: this.note,
            noteGood: this.noteGood,
            message,
            confirm: this.confirm,
            skill: this.skill,
            holding: this.heldAt > 0 && performance.now() - this.heldAt > HOLD_START,
        };
    }

    /** The text box the page's own input lies over: which, where (view units), what's in it, its hint, many lines. */
    field(
        layout: Layout,
        h: number,
        bleed: number,
    ): {
        key: string;
        box: { x: number; y: number; w: number; h: number };
        value: string;
        hint: string;
        lines: boolean;
    } | null {
        if (this.menu || !this.account.guild) return null;
        let key: string | null = null;
        if (this.page === 'ranking' || this.page === 'list') key = 'search';
        else if (this.page === 'create') key = this.active;
        else if (this.page === 'settings' && this.mine?.role === 'leader') key = 'motto';
        else if (this.page === 'home' && this.editingNotice) key = 'notice';
        if (!key) return null;
        const box = guildField(layout, h, bleed, this.view(false, key), key);
        if (!box) return null;
        const hints: Record<string, string> = {
            search: 'Search guild by name or tag…',
            name: '3 to 20 letters',
            tag: '2 to 4 letters, e.g. TWS',
            motto: 'A line about your guild…',
            notice: 'Write to your guild…',
        };
        return { key, box, value: this.fields[key] ?? '', hint: hints[key] ?? '', lines: key === 'notice' };
    }

    /** What's typed into the page's input. */
    setText(v: string): void {
        const key =
            this.page === 'ranking' || this.page === 'list'
                ? 'search'
                : this.page === 'create'
                  ? this.active
                  : this.page === 'settings'
                    ? 'motto'
                    : 'notice';
        const max = { search: 24, name: 20, tag: 4, motto: 60, notice: 300 }[key] ?? 60;
        this.fields[key] = key === 'tag' ? v.toUpperCase().slice(0, max) : v.slice(0, max);
        if (key === 'search') {
            this.searchAt = performance.now();
            this.listPage = 1;
        }
    }

    /** Enter in the page's input: search, the next box on the create page (or make the guild), save the motto. */
    submitText(): void {
        if (this.page === 'ranking' || this.page === 'list') void this.fetchList();
        else if (this.page === 'create') {
            const order = ['name', 'tag', 'motto'];
            const next = order.indexOf(this.active) + 1;
            if (next < order.length) this.active = order[next];
            else void this.press('create:go');
        } else if (this.page === 'settings') void this.press('set:motto');
    }

    /**
     * The keys, taps and wheel on the screen. Answers true when the player leaves it (Esc on a page with nowhere
     * further back).
     */
    step(pr: Set<string>, input: Input, layout: Layout, h: number, bleed: number): boolean {
        const now = performance.now();
        if (now - this.polledAt > POLL) {
            this.polledAt = now;
            void this.account.refreshGuild();
        }
        if (this.searchAt && now - this.searchAt > 400) {
            this.searchAt = 0;
            void this.fetchList();
        }
        // A page a member can't have (or a guildless player can't) since the guild changed: back home.
        const member = !!this.mine;
        if (this.page !== 'view' && this.page !== 'banner' && !(member ? MEMBER_PAGES : LONE_PAGES).includes(this.page))
            this.go('home');
        const fits = guildLines(layout, h, bleed, 'ranking');
        if (fits !== this.perPage) {
            this.perPage = fits;
            if (this.page === 'ranking' || this.page === 'list') void this.fetchList();
        }
        const v = this.view(false, null);
        const hits = guildHits(layout, h, bleed, v);
        // Esc: close the menu or the notice, leave the builder or a guild looked at, or leave the screen.
        if (pr.has('Escape')) {
            if (this.skill) {
                this.focus = `skill:${this.skill}`;
                this.skill = null;
            } else if (this.menu) this.menu = null;
            else if (this.editingNotice) this.editingNotice = false;
            else if (this.page === 'banner' || this.page === 'view') this.page = this.from;
            else return true;
            this.ui('tick');
            return false;
        }
        if (pr.has('Tab')) {
            if (this.page === 'banner') this.section = (this.section + 1) % PARTS.length;
            else {
                const pages = member ? MEMBER_PAGES : LONE_PAGES;
                const at = pages.indexOf(this.page === 'view' ? this.from : this.page);
                this.go(pages[(at + 1) % pages.length]);
            }
            this.ui('tick');
            return false;
        }
        // The banner builder: ▲ ▼ pick the part, ◀ ▶ its choice, Enter saves.
        if (this.page === 'banner') {
            const dirY =
                (pr.has('ArrowDown') || pr.has('KeyS') ? 1 : 0) - (pr.has('ArrowUp') || pr.has('KeyW') ? 1 : 0);
            const dirX =
                (pr.has('ArrowRight') || pr.has('KeyD') ? 1 : 0) - (pr.has('ArrowLeft') || pr.has('KeyA') ? 1 : 0);
            if (dirY) this.section = (this.section + dirY + PARTS.length) % PARTS.length;
            if (dirX) this.stepPart(dirX);
            if (dirX || dirY) this.ui('tick');
            if (['Enter', 'NumpadEnter'].some(k => pr.has(k))) void this.press('banner:save');
        } else {
            // The keyboard's focus walks the page's focusable parts.
            const order = hits.filter(x => x.focus).reverse();
            const menuItems = this.menu ? this.memberItems(this.menu.line) : [];
            const dir =
                (['ArrowDown', 'KeyS', 'ArrowRight', 'KeyD'].some(k => pr.has(k)) ? 1 : 0) -
                (['ArrowUp', 'KeyW', 'ArrowLeft', 'KeyA'].some(k => pr.has(k)) ? 1 : 0);
            if (this.menu && dir) this.menu.index = (this.menu.index + dir + menuItems.length) % menuItems.length;
            else if (dir && order.length) {
                const at = order.findIndex(x => x.id === this.focus);
                // On a list's last line in view, going on scrolls the list instead.
                const total = this.lines();
                const shown = guildLines(layout, h, bleed, this.page);
                const onRow = this.focus.startsWith('row:');
                if (
                    onRow &&
                    dir > 0 &&
                    at >= 0 &&
                    order[at + 1]?.id.startsWith('row:') === false &&
                    this.start + shown < total &&
                    this.page === 'members'
                )
                    this.start++;
                else if (
                    onRow &&
                    dir < 0 &&
                    at >= 0 &&
                    !order[at - 1]?.id.startsWith('row:') &&
                    this.start > 0 &&
                    this.page === 'members'
                )
                    this.start--;
                else this.focus = order[at < 0 ? 0 : (at + dir + order.length) % order.length].id;
                this.ui('tick');
            }
            if (['Enter', 'Space', 'NumpadEnter', 'KeyZ'].some(k => pr.has(k))) {
                if (this.menu) void this.press(`menu:${this.menu.index}`);
                else if (this.focus) void this.press(this.focus);
            }
        }
        // Holding Cooperate (a finger or the mouse kept on it) cooperates again and again.
        const held = input.pointer,
            coopBox = hits.find(x => x.id === 'skill:coop')?.box;
        const onCoop =
            !!held &&
            !!coopBox &&
            held.x >= coopBox.x &&
            held.x <= coopBox.x + coopBox.w &&
            held.y >= coopBox.y &&
            held.y <= coopBox.y + coopBox.h;
        if (!onCoop) this.heldAt = 0;
        else if (!this.heldAt) {
            this.heldAt = now;
            this.heldLast = now;
        } else if (now - this.heldAt > HOLD_START && now - this.heldLast > HOLD_EVERY && !this.busy) {
            this.heldLast = now;
            void this.cooperate();
        }
        // A tap presses whatever it lands on (the menu first; a tap off the menu closes it).
        const tap = input.tap;
        if (tap) {
            const hit = hits.find(
                x => tap.x >= x.box.x && tap.x <= x.box.x + x.box.w && tap.y >= x.box.y && tap.y <= x.box.y + x.box.h,
            );
            if (this.menu && !hit?.id.startsWith('menu:')) {
                this.menu = null;
                this.ui('tick');
            } else if (hit) void this.press(hit.id);
        }
        // The wheel scrolls the members' list.
        this.wheel += input.wheel;
        while (Math.abs(this.wheel) >= 60) {
            const d = Math.sign(this.wheel);
            this.scroll(d, layout, h, bleed);
            this.wheel -= d * 60;
        }
        return false;
    }

    /** Cooperate once on the guild's focus skill: crests into its EXP, saying what came of it. */
    private async cooperate(): Promise<void> {
        if (this.busy) return;
        this.busy = true;
        try {
            const before = this.mine?.skills.find(s => s.code === this.mine?.focus)?.level ?? 0;
            const r = await this.account.guildCall<{ done: number; code: GuildSkillCode; level: number }>(
                'POST',
                '/cooperate',
                { times: 1 },
            );
            const name = guildSkill(r.code, this.skillDefs)?.name ?? 'The skill';
            if (r.level > before) this.say(`${name} reached Lv. ${r.level}!`, true);
            else this.say(`+${r.done * COOP_EXP} EXP to ${name}`, true);
            this.ui('ok');
        } catch (e) {
            this.say((e as Error).message, false);
            this.heldAt = 0;
        } finally {
            this.busy = false;
        }
    }

    /** How many lines the page's list has (members or requests). */
    private lines(): number {
        const g = this.mine;
        if (!g) return 0;
        return this.sub === 'requests' ? g.requests.length : g.roster.length;
    }

    /** Scroll the page's list by `d` lines. */
    private scroll(d: number, layout: Layout, h: number, bleed: number): void {
        if (this.page !== 'members') return;
        const max = Math.max(0, this.lines() - guildLines(layout, h, bleed, 'members'));
        this.start = Math.max(0, Math.min(max, this.start + d));
    }

    /** Step the builder's part showing to its next (`d` 1) or previous choice, past frames the guild hasn't reached. */
    private stepPart(d: number): void {
        const [key, n] = PARTS[this.section];
        const level = this.mine?.level ?? 1;
        let i = this.draft[key];
        for (let k = 0; k < n; k++) {
            i = (i + d + n) % n;
            if (key !== 'frame' || frameLevel(i) <= level) break;
        }
        this.draft = { ...this.draft, [key]: i };
    }

    /** Ask to be sure of `id` first: true once it's pressed a second time within a few seconds. */
    private sure(id: string): boolean {
        if (this.confirm === id) {
            this.confirm = null;
            return true;
        }
        this.confirm = id;
        this.confirmAt = performance.now();
        this.ui('tick');
        return false;
    }

    /** Press the part `id` (a tap on it, or Enter with the keyboard on it). */
    private async press(id: string): Promise<void> {
        const [kind, a, b] = id.split(':');
        const g = this.mine;
        const n = Number(a);
        switch (kind) {
            case 'nav': {
                if (this.page === 'banner') this.section = n;
                else this.go((g ? MEMBER_PAGES : LONE_PAGES)[n]);
                this.ui('tick');
                return;
            }
            case 'skill':
                if (a === 'close' || a === 'back') {
                    if (this.skill) this.focus = `skill:${this.skill}`;
                    this.skill = null;
                } else if (a === 'coop') {
                    // A press cooperates once now (holding it goes on, see step).
                    if (!this.heldAt || performance.now() - this.heldAt < HOLD_START) await this.cooperate();
                    return;
                } else if (a === 'focus') {
                    const code = this.skill;
                    if (code)
                        await this.call(
                            'PUT',
                            '/focus',
                            { skill: code },
                            `${guildSkill(code, this.skillDefs)?.name} is the focus now`,
                        );
                    return;
                } else if (a === 'window') return;
                else if (guildSkill(a, this.skillDefs)) {
                    this.skill = a as GuildSkillCode;
                    this.focus = 'skill:coop';
                }
                this.ui('tick');
                return;
            case 'sub':
                this.sub = a === 'requests' ? 'requests' : 'members';
                this.start = 0;
                this.ui('tick');
                return;
            case 'up':
            case 'down':
                this.start = Math.max(0, this.start + (kind === 'up' ? -1 : 1));
                return;
            case 'row':
                this.focus = id;
                if (this.page === 'ranking' || this.page === 'list') {
                    const guild = this.list?.guilds[n];
                    if (guild) await this.look(guild.id);
                } else if (this.page === 'asked') {
                    const guild = this.account.guild?.asked[n];
                    if (guild) await this.look(guild.id);
                }
                return;
            case 'view':
                if (a === 'back') {
                    this.page = this.from;
                    this.ui('tick');
                } else if (a === 'join') await this.join();
                else {
                    const guild = this.page === 'asked' ? this.account.guild?.asked[n] : this.list?.guilds[n];
                    if (guild) await this.look(guild.id);
                }
                return;
            case 'more':
                if (!this.memberItems(n).length) {
                    this.say('Nothing you can do there', false);
                    return;
                }
                this.menu = { line: n, index: 0, confirm: -1 };
                this.ui('ok');
                return;
            case 'menu': {
                if (!this.menu) return;
                const item = this.memberItems(this.menu.line)[n];
                const who = g?.roster[this.menu.line];
                if (!item || !who) return;
                if (item.sure && this.menu.confirm !== n) {
                    this.menu.confirm = n;
                    this.menu.index = n;
                    this.ui('tick');
                    return;
                }
                this.menu = null;
                if (item.act === 'leave') await this.call('POST', '/leave', undefined, 'You left the guild');
                else
                    await this.call(
                        'POST',
                        `/members/${who.id}/${item.act}`,
                        undefined,
                        {
                            promote: `${who.name} is an officer now`,
                            demote: `${who.name} is a member now`,
                            transfer: `${who.name} leads the guild now`,
                            kick: `${who.name} was removed`,
                        }[item.act],
                    );
                return;
            }
            case 'accept':
            case 'decline': {
                const r = g?.requests[n];
                if (r)
                    await this.call(
                        'POST',
                        `/requests/${r.id}/${kind}`,
                        undefined,
                        kind === 'accept' ? `${r.name} joined the guild!` : 'Request declined',
                    );
                return;
            }
            case 'cancel': {
                const r = this.account.guild?.asked[n];
                if (r) await this.call('DELETE', `/requests/${r.id}`, undefined, 'Request taken back');
                return;
            }
            case 'act':
                if (a === 'announce') {
                    if (g?.role === 'member') {
                        this.say('Only the leader and officers keep the notice', false);
                        return;
                    }
                    this.editingNotice = true;
                    this.fields.notice = g?.notice ?? '';
                    this.ui('ok');
                } else if (a === 'chat') this.chat();
                else if (a === 'gift') {
                    if (g?.giftClaimed) this.say("You've claimed today's gift; come back tomorrow", false);
                    else await this.call('POST', '/gift', undefined, `+${g?.gift ?? 0} stardust from your guild!`);
                } else if (a === 'buffs') this.go('skills');
                return;
            case 'notice':
                if (a === 'save') {
                    if (await this.call('PUT', '', { notice: this.fields.notice }, 'Notice posted'))
                        this.editingNotice = false;
                } else this.editingNotice = false;
                return;
            case 'go':
                if (a === 'war') {
                    this.sort = 1;
                    this.go(g ? 'ranking' : 'list');
                } else if (a === 'ranking') {
                    this.sort = 0;
                    this.go(g ? 'ranking' : 'list');
                } else this.go(a as GuildPage);
                this.ui('tick');
                return;
            case 'list':
                if (a === 'filter') this.filter = (this.filter + 1) % FILTERS.length;
                else this.sort = (this.sort + 1) % SORTS.length;
                this.listPage = 1;
                this.ui('tick');
                await this.fetchList();
                return;
            case 'pg':
                this.listPage = n;
                await this.fetchList();
                return;
            case 'field':
                this.active = a;
                return;
            case 'set':
                await this.setting(a);
                return;
            case 'create':
                if (
                    await this.call(
                        'POST',
                        '',
                        {
                            name: this.fields.name,
                            tag: this.fields.tag,
                            motto: this.fields.motto,
                            open: this.open,
                            banner: this.createBanner,
                        },
                        `Welcome to ${this.fields.name}!`,
                    )
                ) {
                    this.fields.name = this.fields.tag = this.fields.motto = '';
                    this.go('home');
                }
                return;
            case 'sec':
                this.section = n;
                return;
            case 'opt': {
                const key = a as keyof GuildBanner,
                    i = Number(b);
                if (key === 'frame' && frameLevel(i) > (g?.level ?? 1)) {
                    this.say(`That frame opens at guild level ${frameLevel(i)}`, false);
                    return;
                }
                this.draft = { ...this.draft, [key]: i };
                this.section = PARTS.findIndex(p => p[0] === key);
                this.ui('tick');
                return;
            }
            case 'banner':
                if (a === 'reset')
                    this.draft = { ...(this.from === 'create' ? DEFAULT_BANNER : (g?.banner ?? DEFAULT_BANNER)) };
                else if (this.from === 'create') {
                    this.createBanner = { ...this.draft };
                    this.page = 'create';
                    this.ui('ok');
                } else if (await this.call('PUT', '', { banner: this.draft }, 'Banner saved')) this.page = this.from;
                return;
        }
    }

    /** A settings button: the motto, who may join, the banner builder, leaving or disbanding. */
    private async setting(a: string): Promise<void> {
        const g = this.mine;
        if (a === 'open' || a === 'closed') {
            if (this.page === 'create') {
                this.open = a === 'open';
                this.ui('tick');
            } else
                await this.call(
                    'PUT',
                    '',
                    { open: a === 'open' },
                    a === 'open' ? 'Anyone may join now' : 'Joining is by request now',
                );
        } else if (a === 'motto') await this.call('PUT', '', { motto: this.fields.motto }, 'Motto saved');
        else if (a === 'banner') {
            this.from = this.page;
            this.draft = { ...(this.page === 'create' ? this.createBanner : (g?.banner ?? DEFAULT_BANNER)) };
            this.section = 0;
            this.page = 'banner';
            this.ui('ok');
        } else if (a === 'leave') {
            if (this.sure('set:leave')) await this.call('POST', '/leave', undefined, 'You left the guild');
        } else if (a === 'disband') {
            if (this.sure('set:disband')) await this.call('POST', '/disband', undefined, 'The guild is disbanded');
        }
    }

    /** JOIN (or ask, or take the request back) on a guild looked at. */
    private async join(): Promise<void> {
        const d = this.detail;
        if (!d) return;
        const asked = this.account.guild?.asked.some(x => x.id === d.id);
        if (asked) {
            await this.call('DELETE', `/requests/${d.id}`, undefined, 'Request taken back');
            return;
        }
        if (this.busy) return;
        this.busy = true;
        try {
            const r = await this.account.guildCall<{ result: string }>('POST', `/join/${d.id}`);
            this.ui('ok');
            if (r.result === 'joined') {
                this.say(`Welcome to ${d.name}!`, true);
                this.go('home');
            } else this.say(`Request sent to ${d.name}`, true);
        } catch (e) {
            this.say((e as Error).message, false);
        } finally {
            this.busy = false;
        }
    }
}
