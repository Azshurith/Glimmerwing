// The guild screen (the `guild` phase), after the mockups: a column of pages down the left (a member's Home,
// Members, Skills, Ranking, Quests, Benefits and Settings; a guildless player's Guild Home, Guild List, Create Guild and Join
// Requests; the banner builder's parts) and the page in the main panel, all drawn in code in the menus' look.
// Each page is planned once as a list of parts, each with its box, its id (what a tap or Enter on it does, see
// GuildBoard) and how it's drawn, so drawing, taps and the keyboard's focus all come from the same plan. Laid out in
// design units, five to a view unit, like the Ranking screen.
import * as C from '@/core/config';
import {
    BANNER_COLORS,
    BANNER_EMBLEMS,
    BANNER_FRAMES,
    BANNER_PATTERNS,
    BANNER_SHAPES,
    GUILD_PERKS,
    frameLevel,
    guildXpFor,
} from '@/data/guilds';
import { drawTrophy } from '@/render/icons';
import { ARCADE, SANS } from '@/render/theme';
import { enter } from '@/render/transition';
import type {
    GuildBanner,
    GuildMember,
    GuildSkillCode,
    GuildSkillDef,
    GuildSkillState,
    GuildSummary,
    GuildView,
    Layout,
} from '@/types';
import {
    COOP_COST,
    COOP_EXP,
    GUILD_SKILLS,
    skillValue,
    guildSkill,
    skillExpFor,
    skillLevels,
    skillOpen,
} from '@/data/guild-skills';
import { drawBanner, emblem } from './banner';
import { roundRect } from './emblems';
import { shine } from './kit';
import { tallMenuFit } from './menu-fit';
import type { MenuFit } from './menu-fit';
import { goldGradient, keyHints, ornateScreen, ornateTitle } from './ornate';
import { capsuleTab } from './profile-screen';
import { arrowButton, medal, TONES } from './ranking-screen';
import { glassPanel } from './roster-screen';
import { drawPadlock } from './map-screen';

/** A box, in design or view units. */
export interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}

/** Design units to a view unit. */
const UNIT = 5;

/** How a part that's only a tap target (a text box the page's input lies over) is drawn: not at all. */
const hidden = (): void => undefined;

/**
 * A part of a page: its box and id (for taps and the keyboard; none for decoration), whether the keyboard can land
 * on it, and how it's drawn (`on` while the keyboard is on it).
 */
interface Part {
    id?: string;
    box?: Box;
    focus?: boolean;
    draw: (ctx: CanvasRenderingContext2D, t: number, on: boolean) => void;
}

/** Where the screen sits: its design area at (x, y) in the screen's units (under `fit` on a phone), its panels. */
interface GuildLayout {
    tall: boolean;
    fit: MenuFit | null;
    x: number;
    y: number;
    w: number;
    h: number;
    side: Box | null;
    main: Box;
}

/** The screen laid out for a view `h` tall (a phone's) or widened by `bleed` (landscape). */
function guildLayout(layout: Layout, h: number, bleed: number): GuildLayout {
    const tall = layout === 'tall';
    const fit = tall ? tallMenuFit(h) : null;
    const x = tall ? 6 : -bleed + 8,
        y = tall ? 40 : 36;
    const w = tall ? (C.TALL_W - 12) * UNIT : (C.VIEW_W + 2 * bleed - 16) * UNIT,
        hh = tall ? (fit!.h - y - 24) * UNIT : (C.VIEW_H - y - 22) * UNIT;
    if (tall) return { tall, fit, x, y, w, h: hh, side: null, main: { x: 0, y: 262, w, h: hh - 262 } };
    const sw = Math.min(500, w * 0.21);
    return {
        tall,
        fit,
        x,
        y,
        w,
        h: hh,
        side: { x: 0, y: 0, w: sw, h: hh },
        main: { x: sw + 30, y: 0, w: w - sw - 30, h: hh },
    };
}

/**
 * The page tabs' boxes: down the side panel in landscape (closer together when there are many), in two rows across
 * the top on a phone (three to a row, or four for a member's seven pages).
 */
function navBoxes(L: GuildLayout, n: number): Box[] {
    if (L.side) {
        const pitch = Math.min(140, (L.side.h - 60) / n);
        return Array.from({ length: n }, (_, i) => ({ x: 34, y: 44 + i * pitch, w: L.side!.w - 68, h: pitch - 24 }));
    }
    const per = n > 6 ? 4 : 3,
        tw = (L.w - (per - 1) * 16) / per;
    return Array.from({ length: n }, (_, i) => ({
        x: (i % per) * (tw + 16),
        y: Math.floor(i / per) * 124,
        w: tw,
        h: 110,
    }));
}

/** A box in design units, in view units (where taps land). */
function toView(L: GuildLayout, b: Box): Box {
    const s = L.fit ? L.fit.s : 1,
        ox = L.fit ? L.fit.x : 0;
    return { x: ox + (L.x + b.x / UNIT) * s, y: (L.y + b.y / UNIT) * s, w: (b.w / UNIT) * s, h: (b.h / UNIT) * s };
}

/** How many lines of a list page fit (members, guilds, requests), for the board's scrolling. */
export function guildLines(layout: Layout, h: number, bleed: number, page: string): number {
    const L = guildLayout(layout, h, bleed);
    return listRows(L, page === 'members' ? 120 : page === 'asked' ? 0 : 110).length;
}

/** The parts of the page `v` shows, with their tap targets in view units (the last drawn first in the list). */
export function guildHits(
    layout: Layout,
    h: number,
    bleed: number,
    v: GuildView,
): { id: string; box: Box; focus: boolean }[] {
    const L = guildLayout(layout, h, bleed);
    return plan(L, v)
        .filter(p => p.id && p.box)
        .map(p => ({ id: p.id!, box: toView(L, p.box!), focus: !!p.focus }))
        .reverse();
}

/** Where the page's own text input lies over the field `key` (in view units), if that field is on the page. */
export function guildField(layout: Layout, h: number, bleed: number, v: GuildView, key: string): Box | null {
    const L = guildLayout(layout, h, bleed);
    const p = plan(L, v).find(x => x.id === `field:${key}`);
    if (!p?.box) return null;
    const b = p.box,
        tall = key === 'notice';
    const inside = tall
        ? { x: b.x + 30, y: b.y + 24, w: b.w - 60, h: b.h - 48 }
        : {
              x: b.x + b.h * 0.45 + (key === 'search' ? b.h * 0.64 : 0),
              y: b.y + b.h * 0.12,
              w: b.w - b.h * 0.9,
              h: b.h * 0.76,
          };
    if (key === 'search') inside.w -= b.h * 0.64;
    return toView(L, inside);
}

/** The guild screen. */
export class GuildScreen {
    /** Draw on `ctx`. */
    constructor(private ctx: CanvasRenderingContext2D) {}

    /** Draw the screen; `h` is the view's height on a phone, `bleed` how far a widened landscape view reaches. */
    draw(v: GuildView, t: number, layout: Layout = 'wide', h: number = C.TALL_H, bleed = 0): void {
        const ctx = this.ctx;
        const L = guildLayout(layout, h, bleed);
        ctx.save();
        let W: number = C.VIEW_W,
            H: number = C.VIEW_H;
        if (L.fit) {
            ctx.translate(L.fit.x, 0);
            ctx.scale(L.fit.s, L.fit.s);
            W = C.TALL_W;
            H = L.fit.h;
            bleed = L.fit.bleed;
        }
        const title =
            v.page === 'list' || (v.page === 'ranking' && !v.mine)
                ? 'GUILD LIST'
                : v.page === 'create'
                  ? 'CREATE GUILD'
                  : 'GUILD';
        enter(ctx, 'bg', () => ornateScreen(ctx, t, W, H, bleed, '', L.tall));
        enter(ctx, 'bar', () => ornateTitle(ctx, title, W, t, L.tall));
        ctx.save();
        ctx.translate(L.x, L.y);
        ctx.scale(1 / UNIT, 1 / UNIT);
        const parts = plan(L, v);
        enter(ctx, 'panels', () => {
            for (const p of parts) p.draw(ctx, t, !!p.id && p.id === v.focus);
        });
        ctx.restore();
        enter(ctx, 'hint', () =>
            keyHints(
                ctx,
                v.page === 'banner'
                    ? [
                          [['▲', '▼'], 'PART'],
                          [['◀', '▶'], 'CHOOSE'],
                          [['ENTER'], 'SAVE'],
                          [['ESC'], 'BACK'],
                      ]
                    : [
                          [['TAB'], 'PAGES'],
                          [['▲', '▼'], 'MOVE'],
                          [['ENTER'], 'SELECT'],
                          [['ESC'], 'BACK'],
                      ],
                W / 2,
                v.touch
                    ? [
                          [['TAP'], 'A BUTTON'],
                          [['BACK'], 'RETURN'],
                      ]
                    : null,
            ),
        );
        ctx.restore();
    }
}

// ---- the plan ------------------------------------------------------------------------------------------------

/** Everything on the screen for `v`: the side panel and its tabs, the main panel, the page, news and the menu. */
function plan(L: GuildLayout, v: GuildView): Part[] {
    const parts: Part[] = [];
    if (L.side) {
        const side = L.side;
        parts.push({ draw: (ctx, t) => frame(ctx, side, 40, t, 0.4) });
    }
    navBoxes(L, v.nav.length).forEach((b, i) =>
        parts.push({
            id: `nav:${i}`,
            box: b,
            draw: (ctx, t) =>
                navTab(
                    ctx,
                    b,
                    v.nav[i],
                    i === v.navAt,
                    t,
                    L.tall,
                    v.page === 'banner'
                        ? 0
                        : i === 3 && !v.mine
                          ? v.asked.length
                          : i === 1 && v.mine && v.mine.role !== 'member'
                            ? v.mine.requests.length
                            : 0,
                ),
        }),
    );
    parts.push({ draw: (ctx, t) => frame(ctx, L.main, 44, t, 1.1) });
    if (v.message) parts.push({ draw: ctx => message(ctx, v.message, L.main, L.tall) });
    else
        switch (v.page) {
            case 'home':
                if (v.mine) homePage(parts, L, v);
                else lonelyPage(parts, L, v);
                break;
            case 'members':
                membersPage(parts, L, v);
                break;
            case 'skills':
                skillsPage(parts, L, v);
                break;
            case 'ranking':
            case 'list':
                listPage(parts, L, v);
                break;
            case 'quests':
                questsPage(parts, L, v);
                break;
            case 'benefits':
                benefitsPage(parts, L, v);
                break;
            case 'settings':
                settingsPage(parts, L, v);
                break;
            case 'create':
                createPage(parts, L, v);
                break;
            case 'asked':
                askedPage(parts, L, v);
                break;
            case 'view':
                viewPage(parts, L, v);
                break;
            case 'banner':
                builderPage(parts, L, v);
                break;
        }
    if (v.note) {
        const m = L.main;
        const b = { x: m.x + m.w * 0.2, y: m.y + m.h - 82, w: m.w * 0.6, h: 64 };
        parts.push({
            draw: ctx => {
                ctx.fillStyle = 'rgba(12,4,28,0.92)';
                roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
                ctx.fill();
                ctx.strokeStyle = v.noteGood ? '#c8f55a' : '#ff9db0';
                ctx.lineWidth = 3;
                ctx.stroke();
                text(
                    ctx,
                    v.note,
                    b.x + b.w / 2,
                    b.y + b.h * 0.64,
                    b.h * 0.42,
                    v.noteGood ? '#e4ffb0' : '#ffd0da',
                    'center',
                    b.w - 40,
                    800,
                );
            },
        });
    }
    if (v.menu) menuParts(parts, v);
    if (v.skill && v.mine && v.page === 'skills') {
        // While a skill's window is open, only it answers taps and the keyboard.
        for (const p of parts) {
            delete p.id;
            p.focus = false;
        }
        skillWindow(parts, L, v);
    }
    return parts;
}

// ---- pages ---------------------------------------------------------------------------------------------------

/** The member's Home: the banner, name, level and XP, motto, the stats card, four actions, the notice and activity. */
function homePage(parts: Part[], L: GuildLayout, v: GuildView): void {
    const g = v.mine!,
        m = L.main,
        tall = L.tall;
    const bw = tall ? 300 : 320,
        bh = bw * 1.3;
    const banner = { x: m.x + (tall ? 34 : 50), y: m.y + 30, w: bw, h: bh };
    parts.push({ draw: (ctx, t) => bannerGlow(ctx, g.banner, banner, t) });
    const tx = banner.x + bw + (tall ? 30 : 50);
    const right = tall ? m.x + m.w - 34 : m.x + m.w - 620;
    parts.push({
        draw: ctx => {
            text(ctx, g.name, tx, m.y + 100, tall ? 64 : 80, '#ffe27a', 'left', right - tx, 900);
            text(ctx, `[${g.tag}]`, tx, m.y + 160, tall ? 40 : 44, '#e2ccff', 'left', 300, 800);
        },
    });
    levelBar(parts, { x: tx, y: m.y + 186, w: right - tx, h: tall ? 64 : 70 }, g.level, g.xp);
    parts.push({
        draw: ctx =>
            text(
                ctx,
                g.motto ? `★ ${g.motto} ★` : '★ No motto yet ★',
                tx,
                m.y + (tall ? 320 : 330),
                tall ? 36 : 44,
                '#ffe9a0',
                'left',
                right - tx,
                700,
            ),
    });
    // The stats card: members, place, leader.
    const card = tall
        ? { x: m.x + 34, y: banner.y + bh + 30, w: m.w - 68, h: 260 }
        : { x: m.x + m.w - 580, y: m.y + 30, w: 550, h: 250 };
    statsCard(parts, card, g, tall);
    // The four actions.
    const ay = tall ? card.y + card.h + 30 : m.y + 370,
        ah = tall ? 180 : 160;
    const ax0 = tall ? m.x + 34 : tx - 20,
        aw = tall ? m.w - 68 : m.x + m.w - 30 - ax0;
    const canNotice = g.role !== 'member';
    const actions: [string, string, string, boolean][] = [
        ['act:announce', 'Announce', 'horn', canNotice],
        ['act:chat', 'Guild Chat', 'chat', true],
        ['act:gift', g.giftClaimed ? 'Claimed ✓' : 'Guild Gifts', 'gift', !g.giftClaimed],
        ['act:buffs', 'Guild Skills', 'shield', true],
    ];
    const cols = 4,
        gap = 24,
        cw = (aw - gap * (cols - 1)) / cols;
    actions.forEach(([id, label, icon, live], i) => {
        const b = { x: ax0 + i * (cw + gap), y: ay, w: cw, h: ah };
        parts.push({ id, box: b, focus: true, draw: (ctx, t, on) => actionCard(ctx, b, label, icon, live, on, t) });
    });
    // The notice and the activity, side by side (stacked on a phone).
    const top = ay + ah + 36,
        bottom = m.y + m.h - 30;
    const half = tall ? null : (m.w - 90) / 2;
    const notice = tall
        ? { x: m.x + 30, y: top, w: m.w - 60, h: (bottom - top - 30) * 0.48 }
        : { x: m.x + 30, y: top, w: half!, h: bottom - top };
    const activity = tall
        ? { x: m.x + 30, y: notice.y + notice.h + 30, w: m.w - 60, h: bottom - notice.y - notice.h - 30 }
        : { x: m.x + 60 + half!, y: top, w: half!, h: bottom - top };
    noticePanel(parts, notice, v, canNotice);
    activityPanel(parts, activity, v);
}

/** The guildless player's Guild Home: a word of welcome under a pale banner, and the ways in. */
function lonelyPage(parts: Part[], L: GuildLayout, v: GuildView): void {
    const m = L.main,
        cx = m.x + m.w / 2;
    const bw = L.tall ? 320 : 300;
    const banner = { x: cx - bw / 2, y: m.y + 60, w: bw, h: bw * 1.3 };
    parts.push({
        draw: (ctx, t) => {
            ctx.save();
            ctx.globalAlpha = 0.55;
            drawBanner(
                ctx,
                { shape: 0, emblem: 0, frame: 1, pattern: 0, color: 2 },
                banner.x,
                banner.y,
                banner.w,
                banner.h,
                t,
            );
            ctx.restore();
            text(
                ctx,
                "YOU'RE NOT IN A GUILD YET",
                cx,
                banner.y + banner.h + 90,
                L.tall ? 52 : 64,
                '#ffe27a',
                'center',
                m.w - 80,
                900,
            );
            text(
                ctx,
                'Join one to chat, claim a daily gift, take on weekly quests',
                cx,
                banner.y + banner.h + 160,
                L.tall ? 34 : 40,
                '#efe6ff',
                'center',
                m.w - 80,
                700,
            );
            text(
                ctx,
                'and climb the Guild War together, or make your own.',
                cx,
                banner.y + banner.h + 210,
                L.tall ? 34 : 40,
                '#efe6ff',
                'center',
                m.w - 80,
                700,
            );
        },
    });
    const by = banner.y + banner.h + 270,
        bw2 = L.tall ? (m.w - 100) / 2 : 440;
    const buttons: [string, string, boolean][] = [
        ['go:list', 'FIND A GUILD', true],
        ['go:create', 'CREATE A GUILD', false],
    ];
    buttons.forEach(([id, label, gold], i) => {
        const b = { x: cx - bw2 - 20 + i * (bw2 + 40), y: by, w: bw2, h: 110 };
        parts.push({ id, box: b, focus: true, draw: (ctx, t, on) => button(ctx, b, label, gold, on, t) });
    });
    if (v.asked.length) {
        const b = { x: cx - 300, y: by + 150, w: 600, h: 80 };
        parts.push({
            id: 'go:asked',
            box: b,
            focus: true,
            draw: (ctx, t, on) =>
                button(
                    ctx,
                    b,
                    `YOU'VE ASKED ${v.asked.length} ${v.asked.length === 1 ? 'GUILD' : 'GUILDS'}`,
                    false,
                    on,
                    t,
                ),
        });
    }
}

/** Members: the members (or, for the leader and officers, the requests to join), a line each. */
function membersPage(parts: Part[], L: GuildLayout, v: GuildView): void {
    const g = v.mine!,
        m = L.main;
    const officer = g.role !== 'member';
    const subs: [string, string][] = [['sub:members', `MEMBERS (${g.members}/${g.cap})`]];
    if (officer) subs.push(['sub:requests', `REQUESTS (${g.requests.length})`]);
    const sw = (m.w - 60 - 20 * (subs.length - 1)) / subs.length;
    subs.forEach(([id, label], i) => {
        const b = { x: m.x + 30 + i * (sw + 20), y: m.y + 28, w: sw, h: 92 };
        const on = (i === 0) === (v.sub === 'members');
        parts.push({ id, box: b, draw: (ctx, t) => button(ctx, b, label, on, false, t) });
    });
    const rows = listRows(L, 120);
    if (v.sub === 'requests' && officer) {
        if (!g.requests.length)
            parts.push({ draw: ctx => emptyLine(ctx, 'No one is asking to join right now', rows, L.tall) });
        g.requests.slice(v.start, v.start + rows.length).forEach((r, k) => {
            const b = rows[k],
                i = v.start + k;
            const bw = L.tall ? 170 : 210;
            const yes = { x: b.x + b.w - 2 * bw - 40, y: b.y + b.h * 0.16, w: bw, h: b.h * 0.68 };
            const no = { x: b.x + b.w - bw - 20, y: yes.y, w: bw, h: yes.h };
            parts.push({
                id: `row:${i}`,
                box: b,
                focus: true,
                draw: (ctx, t, on) => {
                    rowGlass(ctx, b, i, on, t);
                    person(ctx, b, r.name, r.avatar, r.level, `Asked ${ago(r.at)}`, '#d8b8ff', null, L.tall, t, yes.x);
                },
            });
            parts.push({ id: `accept:${i}`, box: yes, draw: (ctx, t) => button(ctx, yes, 'ACCEPT', true, false, t) });
            parts.push({ id: `decline:${i}`, box: no, draw: (ctx, t) => button(ctx, no, 'DECLINE', false, false, t) });
        });
        scroller(parts, rows, v.start, g.requests.length);
        return;
    }
    g.roster.slice(v.start, v.start + rows.length).forEach((p, k) => {
        const b = rows[k],
            i = v.start + k;
        const more = { x: b.x + b.w - (L.tall ? 110 : 120), y: b.y + b.h * 0.18, w: L.tall ? 90 : 100, h: b.h * 0.64 };
        parts.push({
            id: `row:${i}`,
            box: b,
            focus: true,
            draw: (ctx, t, on) => {
                rowGlass(ctx, b, i, on, t);
                memberLine(ctx, b, p, L.tall, t, more.x);
            },
        });
        parts.push({ id: `more:${i}`, box: more, draw: ctx => roundButton(ctx, more, 'more') });
    });
    scroller(parts, rows, v.start, g.roster.length);
}

/** The guild list (the member's Ranking, or the guildless Guild List): search, filter, sort, a line per guild, pages. */
function listPage(parts: Part[], L: GuildLayout, v: GuildView): void {
    const m = L.main,
        tall = L.tall;
    const top = m.y + 28,
        fh = 86;
    const fw = tall ? m.w - 60 : m.w * 0.42;
    const search = { x: m.x + 30, y: top, w: fw, h: fh };
    parts.push({ id: 'field:search', box: search, draw: hidden });
    parts.push({
        draw: ctx =>
            inputBox(
                ctx,
                search,
                v.live === 'search' ? '' : (v.fields.search ?? ''),
                v.live === 'search' ? '' : 'Search guild by name or tag…',
                true,
            ),
    });
    const dy = tall ? top + fh + 18 : top;
    const dw = tall ? (m.w - 80) / 2 : (m.w - fw - 120) / 2;
    const dx0 = tall ? m.x + 30 : m.x + 30 + fw + 30;
    const filter = { x: dx0, y: dy, w: dw, h: fh },
        sort = { x: dx0 + dw + 20, y: dy, w: dw, h: fh };
    parts.push({
        id: 'list:filter',
        box: filter,
        focus: true,
        draw: (ctx, _t, on) => dropdown(ctx, filter, v.filter, on),
    });
    parts.push({
        id: 'list:sort',
        box: sort,
        focus: true,
        draw: (ctx, _t, on) => dropdown(ctx, sort, `Sort: ${v.sort}`, on),
    });
    const rows = listRows(L, 110);
    const list = v.list;
    if (!list) {
        parts.push({ draw: ctx => emptyLine(ctx, 'Loading the guilds…', rows, tall) });
        return;
    }
    if (!list.guilds.length)
        parts.push({ draw: ctx => emptyLine(ctx, 'No guilds found. Why not make one?', rows, tall) });
    list.guilds.slice(0, rows.length).forEach((g, k) => {
        const b = rows[k];
        const view = { x: b.x + b.w - (tall ? 150 : 190), y: b.y + b.h * 0.2, w: tall ? 130 : 165, h: b.h * 0.6 };
        parts.push({
            id: `row:${k}`,
            box: b,
            focus: true,
            draw: (ctx, t, on) => guildLine(ctx, b, g, on || g.id === v.mine?.id, k, tall, t, view.x),
        });
        parts.push({ id: `view:${k}`, box: view, draw: (ctx, t) => button(ctx, view, 'VIEW', true, false, t) });
    });
    // The pages along the foot.
    const fy = m.y + m.h - 96;
    const from = (list.page - 1) * rows.length + 1,
        to = from + list.guilds.length - 1;
    parts.push({
        draw: ctx =>
            text(
                ctx,
                list.total ? `Showing ${from}–${to} of ${list.total} Guilds` : 'No guilds',
                m.x + 50,
                fy + 52,
                tall ? 34 : 38,
                '#e2ccff',
                'left',
                tall ? 420 : 700,
                700,
            ),
    });
    const shown = pageNumbers(list.page, list.pages);
    const pw = tall ? 80 : 96;
    let px = m.x + m.w - 40 - shown.length * (pw + 14);
    for (const n of shown) {
        const b = { x: px, y: fy + 6, w: pw, h: 70 };
        px += pw + 14;
        if (n < 0) {
            parts.push({ draw: ctx => text(ctx, '…', b.x + b.w / 2, b.y + 48, 40, '#e2ccff', 'center', b.w, 800) });
            continue;
        }
        parts.push({
            id: `pg:${n}`,
            box: b,
            draw: ctx => {
                ctx.fillStyle = n === list.page ? '#ffd23e' : '#1a0b36';
                roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
                ctx.fill();
                ctx.strokeStyle = goldGradient(ctx, b.y, b.y + b.h);
                ctx.lineWidth = 3;
                ctx.stroke();
                text(
                    ctx,
                    String(n),
                    b.x + b.w / 2,
                    b.y + b.h * 0.66,
                    b.h * 0.44,
                    n === list.page ? '#2a0f04' : '#ffffff',
                    'center',
                    b.w,
                    900,
                );
            },
        });
    }
}

/** Quests: the week's quests with their progress and XP, and how the guild stands in this week's Guild War. */
function questsPage(parts: Part[], L: GuildLayout, v: GuildView): void {
    const g = v.mine!,
        m = L.main,
        tall = L.tall;
    parts.push({
        draw: ctx => {
            text(ctx, 'WEEKLY GUILD QUESTS', m.x + 40, m.y + 80, tall ? 48 : 56, '#ffe27a', 'left', m.w * 0.6, 900);
            text(
                ctx,
                `New quests in ${until(g.weekEnds)}`,
                m.x + m.w - 40,
                m.y + 80,
                tall ? 32 : 38,
                '#e2ccff',
                'right',
                m.w * 0.4,
                700,
            );
        },
    });
    const qh = tall ? 190 : 200;
    g.quests.forEach((q, i) => {
        const b = { x: m.x + 30, y: m.y + 120 + i * (qh + 24), w: m.w - 60, h: qh };
        parts.push({
            draw: (ctx, t) => {
                glassPanel(ctx, b.x, b.y, b.w, b.h, 30);
                questIcon(ctx, q.code, b.x + 90, b.y + b.h / 2, 56, q.done);
                text(
                    ctx,
                    q.name,
                    b.x + 180,
                    b.y + 70,
                    tall ? 40 : 46,
                    '#ffffff',
                    'left',
                    b.w * (tall ? 0.5 : 0.55),
                    800,
                );
                const bar = { x: b.x + 180, y: b.y + 100, w: b.w - 180 - (tall ? 40 : 300), h: 64 };
                progress(
                    ctx,
                    bar,
                    q.progress / q.target,
                    `${q.progress.toLocaleString('en-US')} / ${q.target.toLocaleString('en-US')}`,
                );
                const done = q.done ? 'DONE ✓' : `+${q.xp.toLocaleString('en-US')} XP`;
                if (tall)
                    text(ctx, done, b.x + b.w - 40, b.y + 70, 36, q.done ? '#c8f55a' : '#ffe27a', 'right', 260, 900);
                else text(ctx, done, b.x + b.w - 40, b.y + 148, 44, q.done ? '#c8f55a' : '#ffe27a', 'right', 260, 900);
                if (q.done) shine(ctx, () => roundRect(ctx, b.x, b.y, b.w, b.h, 30), b.x, b.y, b.w, b.h, t, i, 7);
            },
        });
    });
    // The Guild War.
    const wy = m.y + 120 + g.quests.length * (qh + 24) + 10;
    const war = { x: m.x + 30, y: wy, w: m.w - 60, h: m.y + m.h - 30 - wy };
    parts.push({
        draw: (ctx, t) => {
            glassPanel(ctx, war.x, war.y, war.w, war.h, 30);
            swordsIcon(ctx, war.x + 90, war.y + 90, 56);
            text(ctx, 'GUILD WAR', war.x + 180, war.y + 80, tall ? 44 : 52, '#ffe27a', 'left', war.w * 0.5, 900);
            text(
                ctx,
                `Ends in ${until(g.weekEnds)}`,
                war.x + war.w - 40,
                war.y + 80,
                tall ? 32 : 38,
                '#ffb0d8',
                'right',
                war.w * 0.4,
                800,
            );
            text(
                ctx,
                `${g.name} is #${g.warRank} this week with ${g.war.toLocaleString('en-US')} points.`,
                war.x + 180,
                war.y + 140,
                tall ? 32 : 40,
                '#ffffff',
                'left',
                war.w - 220,
                700,
            );
            text(
                ctx,
                'Every win by a member scores 10 points plus the trophies it brings.',
                war.x + 180,
                war.y + 190,
                tall ? 28 : 34,
                '#e2ccff',
                'left',
                war.w - 220,
                700,
            );
            shine(ctx, () => roundRect(ctx, war.x, war.y, war.w, war.h, 30), war.x, war.y, war.w, war.h, t, 3, 8);
        },
    });
    const go = { x: war.x + war.w - (tall ? 380 : 420), y: war.y + war.h - 120, w: tall ? 340 : 380, h: 90 };
    if (war.h > 240)
        parts.push({
            id: 'go:war',
            box: go,
            focus: true,
            draw: (ctx, t, on) => button(ctx, go, 'WAR STANDINGS', true, on, t),
        });
}

/** Benefits: the guild's level and the XP to the next, the daily gift, and the perks opened (and still to come). */
function benefitsPage(parts: Part[], L: GuildLayout, v: GuildView): void {
    const g = v.mine!,
        m = L.main,
        tall = L.tall;
    const top = { x: m.x + 30, y: m.y + 28, w: m.w - 60, h: tall ? 290 : 240 };
    parts.push({
        draw: (ctx, t) => {
            glassPanel(ctx, top.x, top.y, top.w, top.h, 30);
            emblem(ctx, 6, top.x + 100, top.y + 110, 90, t);
            text(
                ctx,
                `GUILD LEVEL ${g.level}`,
                top.x + 190,
                top.y + 80,
                tall ? 46 : 54,
                '#ffe27a',
                'left',
                top.w * 0.5,
                900,
            );
            text(
                ctx,
                `Room for ${g.cap} members · daily gift ${g.gift} stardust`,
                top.x + 190,
                top.y + 135,
                tall ? 30 : 38,
                '#efe6ff',
                'left',
                top.w - 230,
                700,
            );
        },
    });
    levelBar(parts, { x: top.x + 190, y: top.y + 160, w: tall ? top.w - 220 : top.w * 0.55, h: 60 }, g.level, g.xp);
    const gift = tall
        ? { x: top.x + 30, y: top.y + 232 - 14, w: 0, h: 0 }
        : { x: top.x + top.w - 420, y: top.y + 60, w: 380, h: 110 };
    if (!tall)
        parts.push({
            id: 'act:gift',
            box: gift,
            focus: true,
            draw: (ctx, t, on) =>
                button(ctx, gift, g.giftClaimed ? 'CLAIMED TODAY ✓' : `CLAIM +${g.gift} ✦`, !g.giftClaimed, on, t),
        });
    let y = top.y + top.h + 30;
    if (tall) {
        const b = { x: m.x + 30, y, w: m.w - 60, h: 100 };
        parts.push({
            id: 'act:gift',
            box: b,
            focus: true,
            draw: (ctx, t, on) =>
                button(
                    ctx,
                    b,
                    g.giftClaimed ? 'GIFT CLAIMED TODAY ✓' : `CLAIM TODAY'S GIFT +${g.gift} ✦`,
                    !g.giftClaimed,
                    on,
                    t,
                ),
        });
        y += 130;
    }
    const ph = Math.min(tall ? 140 : 108, (m.y + m.h - 30 - y) / GUILD_PERKS.length - 14);
    GUILD_PERKS.forEach((p, i) => {
        const b = { x: m.x + 30, y: y + i * (ph + 14), w: m.w - 60, h: ph };
        const got = g.level >= p.level;
        parts.push({
            draw: ctx => {
                ctx.save();
                if (!got) ctx.globalAlpha = 0.5;
                ctx.fillStyle = i % 2 ? 'rgba(130,70,230,0.28)' : 'rgba(40,16,86,0.55)';
                roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
                ctx.fill();
                pill(ctx, { x: b.x + 24, y: b.y + b.h * 0.2, w: tall ? 130 : 150, h: b.h * 0.6 }, `Lv. ${p.level}`);
                text(
                    ctx,
                    p.name,
                    b.x + (tall ? 180 : 210),
                    b.y + b.h * (tall ? 0.42 : 0.62),
                    b.h * (tall ? 0.3 : 0.4),
                    got ? '#ffe27a' : '#ffffff',
                    'left',
                    tall ? b.w - 260 : 380,
                    900,
                );
                text(
                    ctx,
                    p.text,
                    b.x + (tall ? 180 : 620),
                    b.y + b.h * (tall ? 0.78 : 0.62),
                    b.h * (tall ? 0.24 : 0.34),
                    '#efe6ff',
                    'left',
                    tall ? b.w - 260 : b.w - 720,
                    700,
                );
                if (got) text(ctx, '✓', b.x + b.w - 50, b.y + b.h * 0.66, b.h * 0.5, '#c8f55a', 'center', 60, 900);
                ctx.restore();
                if (!got) drawPadlock(ctx, b.x + b.w - 50, b.y + b.h / 2, b.h * 0.5);
            },
        });
    });
}

/** Settings: the motto, who may join, the banner, and leaving or disbanding (each asking to be pressed again). */
function settingsPage(parts: Part[], L: GuildLayout, v: GuildView): void {
    const g = v.mine!,
        m = L.main,
        tall = L.tall;
    const lead = g.role === 'leader';
    let y = m.y + 40;
    const x0 = m.x + 40,
        w = m.w - 80;
    if (lead) {
        const y1 = y + 40;
        parts.push({ draw: ctx => text(ctx, 'MOTTO', x0, y1, tall ? 36 : 40, '#ffe27a', 'left', w, 900) });
        const motto = { x: x0, y: y + 60, w: w - (tall ? 230 : 280), h: 90 };
        parts.push({ id: 'field:motto', box: motto, draw: hidden });
        parts.push({
            draw: ctx =>
                inputBox(
                    ctx,
                    motto,
                    v.live === 'motto' ? '' : (v.fields.motto ?? ''),
                    v.live === 'motto' ? '' : 'A line about your guild…',
                    false,
                ),
        });
        const save = { x: x0 + w - (tall ? 210 : 260), y: y + 60, w: tall ? 210 : 260, h: 90 };
        parts.push({
            id: 'set:motto',
            box: save,
            focus: true,
            draw: (ctx, t, on) => button(ctx, save, 'SAVE', true, on, t),
        });
        y += 190;
        const y2 = y + 40;
        parts.push({ draw: ctx => text(ctx, 'WHO MAY JOIN', x0, y2, tall ? 36 : 40, '#ffe27a', 'left', w, 900) });
        const opts: [string, string, boolean][] = [
            ['set:open', 'ANYONE, AT ONCE', g.open],
            ['set:closed', 'BY REQUEST', !g.open],
        ];
        const ow = (w - 30) / 2;
        opts.forEach(([id, label, on], i) => {
            const b = { x: x0 + i * (ow + 30), y: y + 60, w: ow, h: 90 };
            parts.push({ id, box: b, focus: true, draw: (ctx, t, f) => button(ctx, b, label, on, f, t) });
        });
        y += 190;
        const bb = { x: x0, y, w: tall ? w : w / 2 - 15, h: 100 };
        parts.push({
            id: 'set:banner',
            box: bb,
            focus: true,
            draw: (ctx, t, on) => button(ctx, bb, 'EDIT BANNER', true, on, t),
        });
        y += 140;
    } else
        parts.push({
            draw: ctx => {
                text(
                    ctx,
                    "Only the guild's leader can change its settings.",
                    x0,
                    m.y + 90,
                    tall ? 36 : 44,
                    '#efe6ff',
                    'left',
                    w,
                    700,
                );
                text(
                    ctx,
                    g.role === 'officer'
                        ? 'As an officer you can answer requests and keep the notice.'
                        : 'Ask your leader or an officer.',
                    x0,
                    m.y + 150,
                    tall ? 30 : 38,
                    '#e2ccff',
                    'left',
                    w,
                    700,
                );
            },
        });
    const ly = m.y + m.h - 150;
    const bw = tall ? (w - 30) / 2 : 360;
    const leave = { x: x0, y: ly, w: bw, h: 100 };
    parts.push({
        id: 'set:leave',
        box: leave,
        focus: true,
        draw: (ctx, t, on) =>
            button(ctx, leave, v.confirm === 'set:leave' ? 'SURE? PRESS AGAIN' : 'LEAVE GUILD', false, on, t, true),
    });
    if (lead) {
        const dis = { x: x0 + bw + 30, y: ly, w: bw, h: 100 };
        parts.push({
            id: 'set:disband',
            box: dis,
            focus: true,
            draw: (ctx, t, on) =>
                button(ctx, dis, v.confirm === 'set:disband' ? 'SURE? PRESS AGAIN' : 'DISBAND', false, on, t, true),
        });
    }
}

/** Create Guild: the banner (and EDIT BANNER) beside the name, tag and motto boxes, who may join, and CREATE. */
function createPage(parts: Part[], L: GuildLayout, v: GuildView): void {
    const m = L.main,
        tall = L.tall;
    const bw = tall ? 300 : 360;
    const banner = { x: m.x + (tall ? (m.w - bw) / 2 : 60), y: m.y + 40, w: bw, h: bw * 1.3 };
    parts.push({ draw: (ctx, t) => bannerGlow(ctx, v.draft, banner, t) });
    const eb = { x: banner.x + (bw - 300) / 2, y: banner.y + banner.h + 20, w: 300, h: 84 };
    parts.push({
        id: 'set:banner',
        box: eb,
        focus: true,
        draw: (ctx, t, on) => button(ctx, eb, 'EDIT BANNER', false, on, t),
    });
    const x0 = tall ? m.x + 40 : banner.x + bw + 80,
        w = tall ? m.w - 80 : m.x + m.w - 40 - x0;
    let y = tall ? eb.y + eb.h + 30 : m.y + 40;
    const fields: [string, string, string][] = [
        ['name', 'GUILD NAME', '3 to 20 letters'],
        ['tag', 'TAG', '2 to 4 letters, e.g. TWS'],
        ['motto', 'MOTTO', 'A line about your guild (optional)'],
    ];
    for (const [key, label, hint] of fields) {
        const b = { x: x0, y: y + 54, w: key === 'tag' ? Math.min(w, 420) : w, h: 86 };
        const ly = y + 38;
        parts.push({ draw: ctx => text(ctx, label, x0, ly, tall ? 32 : 38, '#ffe27a', 'left', w, 900) });
        parts.push({ id: `field:${key}`, box: b, draw: hidden });
        parts.push({
            draw: ctx =>
                inputBox(ctx, b, v.live === key ? '' : (v.fields[key] ?? ''), v.live === key ? '' : hint, false),
        });
        y += tall ? 160 : 175;
    }
    const ow = (w - 30) / 2;
    (
        [
            ['set:open', 'ANYONE MAY JOIN', v.open],
            ['set:closed', 'BY REQUEST', !v.open],
        ] as [string, string, boolean][]
    ).forEach(([id, label, on], i) => {
        const b = { x: x0 + i * (ow + 30), y, w: ow, h: 84 };
        parts.push({ id, box: b, focus: true, draw: (ctx, t, f) => button(ctx, b, label, on, f, t) });
    });
    y += 120;
    const go = { x: x0, y: Math.min(y, m.y + m.h - 130), w, h: 100 };
    parts.push({
        id: 'create:go',
        box: go,
        focus: true,
        draw: (ctx, t, on) => button(ctx, go, 'CREATE GUILD', true, on, t),
    });
}

/** Join Requests: the guilds the player has asked to join, each with CANCEL and VIEW. */
function askedPage(parts: Part[], L: GuildLayout, v: GuildView): void {
    const m = L.main;
    parts.push({
        draw: ctx =>
            text(
                ctx,
                'GUILDS YOU HAVE ASKED TO JOIN',
                m.x + 40,
                m.y + 80,
                L.tall ? 40 : 50,
                '#ffe27a',
                'left',
                m.w - 80,
                900,
            ),
    });
    const rows = listRows(L, 0).map(b => ({ ...b, y: b.y + 30 }));
    if (!v.asked.length)
        parts.push({ draw: ctx => emptyLine(ctx, 'No requests out. Find a guild to join!', rows, L.tall) });
    v.asked.slice(0, rows.length).forEach((g, k) => {
        const b = rows[k];
        const bw = L.tall ? 150 : 190;
        const cancel = { x: b.x + b.w - 2 * bw - 40, y: b.y + b.h * 0.2, w: bw, h: b.h * 0.6 };
        const view = { x: b.x + b.w - bw - 20, y: cancel.y, w: bw, h: cancel.h };
        parts.push({
            id: `row:${k}`,
            box: b,
            focus: true,
            draw: (ctx, t, on) =>
                guildLine(ctx, b, { ...g, rank: g.rank }, on, k, L.tall, t, cancel.x, `Asked ${ago(g.at)}`),
        });
        parts.push({
            id: `cancel:${k}`,
            box: cancel,
            draw: (ctx, t) => button(ctx, cancel, 'CANCEL', false, false, t),
        });
        parts.push({ id: `view:${k}`, box: view, draw: (ctx, t) => button(ctx, view, 'VIEW', true, false, t) });
    });
}

/** A guild looked at from outside: its banner, name, level, motto, stats, notice and members, and JOIN. */
function viewPage(parts: Part[], L: GuildLayout, v: GuildView): void {
    const g = v.detail,
        m = L.main,
        tall = L.tall;
    if (!g) {
        parts.push({ draw: ctx => message(ctx, 'Loading the guild…', m, tall) });
        return;
    }
    const bw = tall ? 260 : 300;
    const banner = { x: m.x + 40, y: m.y + 30, w: bw, h: bw * 1.3 };
    parts.push({ draw: (ctx, t) => bannerGlow(ctx, g.banner, banner, t) });
    const tx = banner.x + bw + 40,
        right = tall ? m.x + m.w - 30 : m.x + m.w - 620;
    parts.push({
        draw: ctx => {
            text(ctx, g.name, tx, m.y + 100, tall ? 60 : 76, '#ffe27a', 'left', right - tx, 900);
            text(
                ctx,
                `[${g.tag}] · ${g.open ? 'Anyone may join' : 'By request'}`,
                tx,
                m.y + 160,
                tall ? 32 : 40,
                '#e2ccff',
                'left',
                right - tx,
                800,
            );
            text(
                ctx,
                g.motto ? `★ ${g.motto} ★` : '',
                tx,
                m.y + 300,
                tall ? 32 : 40,
                '#ffe9a0',
                'left',
                right - tx,
                700,
            );
        },
    });
    levelBar(parts, { x: tx, y: m.y + 186, w: right - tx, h: 64 }, g.level, g.xp);
    const card = tall
        ? { x: m.x + 30, y: banner.y + banner.h + 24, w: m.w - 60, h: 200 }
        : { x: m.x + m.w - 580, y: m.y + 30, w: 550, h: 250 };
    statsCard(parts, card, g, tall);
    // Its notice and its members.
    const top = tall ? card.y + card.h + 24 : m.y + banner.h + 70;
    const bottom = m.y + m.h - 150;
    const nw = tall ? m.w - 60 : (m.w - 90) / 2;
    const notice = { x: m.x + 30, y: top, w: nw, h: tall ? (bottom - top) * 0.4 : bottom - top };
    const crew = tall
        ? { x: m.x + 30, y: notice.y + notice.h + 20, w: m.w - 60, h: bottom - notice.y - notice.h - 20 }
        : { x: m.x + 60 + nw, y: top, w: nw, h: bottom - top };
    parts.push({
        draw: ctx => {
            glassPanel(ctx, notice.x, notice.y, notice.w, notice.h, 30);
            text(ctx, '★ GUILD NOTICE', notice.x + 30, notice.y + 60, 40, '#ffe27a', 'left', notice.w, 900);
            paragraph(
                ctx,
                g.notice || 'No notice yet.',
                notice.x + 34,
                notice.y + 120,
                notice.w - 68,
                notice.h - 130,
                tall ? 32 : 38,
            );
            glassPanel(ctx, crew.x, crew.y, crew.w, crew.h, 30);
            text(ctx, `MEMBERS ${g.members}/${g.cap}`, crew.x + 30, crew.y + 60, 40, '#ffe27a', 'left', crew.w, 900);
        },
    });
    const per = tall ? 5 : 4,
        cell = (crew.w - 60) / per;
    const fitRows = Math.max(1, Math.floor((crew.h - 100) / 150));
    g.roster.slice(0, per * fitRows).forEach((p, i) => {
        const cx = crew.x + 30 + (i % per) * cell + cell / 2,
            cy = crew.y + 140 + Math.floor(i / per) * 150;
        parts.push({
            draw: (ctx, t) => {
                medal(
                    ctx,
                    { rank: 0, name: p.name, avatar: p.avatar, trophies: 0, me: false },
                    cx,
                    cy,
                    42,
                    TONES[p.role === 'leader' ? 0 : p.role === 'officer' ? 1 : 2],
                    t,
                    true,
                );
                text(ctx, p.name, cx, cy + 80, 28, '#ffffff', 'center', cell - 10, 800);
            },
        });
    });
    // What the player can do: join, ask, take back a request, or nothing (full, or already in a guild).
    const asked = v.asked.some(a => a.id === g.id);
    const mine = v.mine?.id === g.id;
    const label = mine
        ? 'YOUR GUILD'
        : v.mine
          ? 'IN A GUILD'
          : asked
            ? 'CANCEL REQUEST'
            : g.members >= g.cap
              ? 'FULL'
              : g.open
                ? 'JOIN GUILD'
                : 'REQUEST TO JOIN';
    const live = !mine && !v.mine && (asked || g.members < g.cap);
    const back = { x: m.x + 30, y: m.y + m.h - 120, w: tall ? (m.w - 90) / 2 : 300, h: 92 };
    const act = { x: m.x + m.w - 30 - (tall ? (m.w - 90) / 2 : 420), y: back.y, w: tall ? (m.w - 90) / 2 : 420, h: 92 };
    parts.push({
        id: 'view:back',
        box: back,
        focus: true,
        draw: (ctx, t, on) => button(ctx, back, 'BACK', false, on, t),
    });
    parts.push({
        id: live ? 'view:join' : undefined,
        box: act,
        focus: live,
        draw: (ctx, t, on) => button(ctx, act, label, live && !asked, on, t, !live),
    });
}

/** The banner builder: the banner large on the left with RESET and SAVE, and every part's choices on the right. */
function builderPage(parts: Part[], L: GuildLayout, v: GuildView): void {
    const m = L.main,
        tall = L.tall;
    const level = v.mine?.level ?? 1;
    const pw = tall ? m.w - 60 : m.w * 0.36;
    const ph = tall ? 560 : m.h - 200;
    const preview = { x: m.x + 30, y: m.y + 30, w: pw, h: ph };
    parts.push({
        draw: (ctx, t) => {
            glassPanel(ctx, preview.x, preview.y, preview.w, preview.h, 30);
            // A ring of light on the floor under it.
            const cx = preview.x + pw / 2,
                fy = preview.y + ph - 60;
            const glow = ctx.createRadialGradient(cx, fy, 10, cx, fy, pw * 0.4);
            glow.addColorStop(0, 'rgba(255,190,255,0.5)');
            glow.addColorStop(1, 'rgba(255,190,255,0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.ellipse(cx, fy, pw * 0.4, 40, 0, 0, Math.PI * 2);
            ctx.fill();
            const bh = ph - 120,
                bw = Math.min(pw - 80, bh / 1.3);
            drawBanner(ctx, v.draft, cx - bw / 2, preview.y + 30, bw, bh, t);
        },
    });
    const by = preview.y + ph + 30,
        bw = (pw - 30) / 2;
    const reset = { x: preview.x, y: by, w: bw, h: 92 },
        save = { x: preview.x + bw + 30, y: by, w: bw, h: 92 };
    parts.push({ id: 'banner:reset', box: reset, draw: (ctx, t, on) => button(ctx, reset, '↺ RESET', false, on, t) });
    parts.push({ id: 'banner:save', box: save, draw: (ctx, t, on) => button(ctx, save, '✓ SAVE', true, on, t) });
    // The choices.
    const x0 = tall ? m.x + 30 : preview.x + pw + 40,
        w = tall ? m.w - 60 : m.x + m.w - 30 - x0;
    let y = tall ? by + 92 + 30 : m.y + 30;
    const sections: [keyof GuildBanner, string, number, number][] = [
        ['shape', 'SELECT BANNER', BANNER_SHAPES.length, 5],
        ['emblem', 'SELECT EMBLEM', BANNER_EMBLEMS.length, 6],
        ['frame', 'SELECT FRAME', BANNER_FRAMES.length, 6],
        ['pattern', 'SELECT PATTERN', BANNER_PATTERNS.length, 5],
        ['color', 'BANNER COLOR', BANNER_COLORS.length, 8],
    ];
    const room = (tall ? m.y + m.h - 30 : m.y + m.h - 30) - y;
    const rowsTotal = sections.reduce((n, [, , count, per]) => n + Math.ceil(count / per), 0);
    const tileH = Math.min(tall ? 140 : 150, (room - sections.length * 80) / rowsTotal - 12);
    sections.forEach(([key, label, count, per], si) => {
        const rows = Math.ceil(count / per);
        const h = 70 + rows * (tileH + 12);
        const sec = { x: x0, y, w, h };
        const lit = si === v.section;
        parts.push({
            id: `sec:${si}`,
            box: { x: sec.x, y: sec.y, w: sec.w, h: 64 },
            draw: ctx => {
                ctx.fillStyle = lit ? 'rgba(255,212,92,0.1)' : 'rgba(20,8,44,0.5)';
                roundRect(ctx, sec.x, sec.y, sec.w, sec.h, 24);
                ctx.fill();
                ctx.strokeStyle = lit ? 'rgba(255,212,92,0.8)' : 'rgba(214,170,255,0.4)';
                ctx.lineWidth = 3;
                ctx.stroke();
                text(ctx, label, sec.x + 30, sec.y + 48, 34, '#ffe27a', 'left', sec.w, 900);
            },
        });
        const tw = (w - 40 - (per - 1) * 12) / per;
        for (let i = 0; i < count; i++) {
            const b = {
                x: x0 + 20 + (i % per) * (tw + 12),
                y: y + 64 + Math.floor(i / per) * (tileH + 12),
                w: tw,
                h: tileH,
            };
            const chosen = v.draft[key] === i;
            const locked = key === 'frame' && frameLevel(i) > level;
            parts.push({
                id: `opt:${key}:${i}`,
                box: b,
                draw: (ctx, t) => optionTile(ctx, b, key, i, chosen, locked, v.draft, t),
            });
        }
        y += h + 14;
    });
}

// ---- pieces of pages ---------------------------------------------------------------------------------------------

/** The lines of a list page (members, guilds) below its top row, as many as fit the room, `top` design units down. */
function listRows(L: GuildLayout, top: number): Box[] {
    const m = L.main;
    const first = m.y + (L.tall && top === 110 ? 240 : top === 0 ? 120 : 140),
        bottom = m.y + m.h - (top === 110 ? 120 : 30);
    const pitch0 = L.tall ? 150 : 120;
    const count = Math.max(1, Math.floor((bottom - first) / pitch0)),
        pitch = (bottom - first) / count;
    return Array.from({ length: count }, (_, i) => ({
        x: m.x + 30,
        y: first + i * pitch,
        w: m.w - 140,
        h: Math.min(L.tall ? 136 : 110, pitch * 0.88),
    }));
}

/** The ▲ ▼ buttons and bar beside a list of `n` lines with `rows` in view, from `start`. */
function scroller(parts: Part[], rows: Box[], start: number, n: number): void {
    const max = Math.max(0, n - rows.length);
    if (!max) return;
    const first = rows[0],
        last = rows[rows.length - 1];
    const bx = first.x + first.w + 30;
    const up = { x: bx, y: first.y, w: 58, h: 58 },
        down = { x: bx, y: last.y + last.h - 58, w: 58, h: 58 };
    const bar = { x: bx + 9, y: up.y + 68, w: 40, h: down.y - 10 - up.y - 68 };
    parts.push({ id: 'up', box: up, draw: ctx => arrowButton(ctx, up, -1, start > 0) });
    parts.push({ id: 'down', box: down, draw: ctx => arrowButton(ctx, down, 1, start < max) });
    parts.push({
        draw: ctx => {
            ctx.fillStyle = 'rgba(20,10,44,0.8)';
            roundRect(ctx, bar.x, bar.y, bar.w, bar.h, bar.w / 2);
            ctx.fill();
            const th = Math.max(70, (bar.h * rows.length) / n);
            ctx.fillStyle = '#f2b53a';
            roundRect(ctx, bar.x + 7, bar.y + 6 + ((bar.h - 12 - th) * start) / max, bar.w - 14, th, (bar.w - 14) / 2);
            ctx.fill();
        },
    });
}

/** The level on a pill, then a bar of the XP toward the next level. */
function levelBar(parts: Part[], b: Box, level: number, xp: number): void {
    parts.push({
        draw: ctx => {
            const pw = b.h * 2.6;
            pill(ctx, { x: b.x, y: b.y, w: pw, h: b.h }, `Lv. ${level}`);
            const lo = guildXpFor(level),
                hi = guildXpFor(level + 1);
            const bar = { x: b.x + pw + 24, y: b.y + b.h * 0.12, w: b.w - pw - 24, h: b.h * 0.76 };
            progress(
                ctx,
                bar,
                level >= 20 ? 1 : (xp - lo) / (hi - lo),
                level >= 20
                    ? `${xp.toLocaleString('en-US')} XP · MAX`
                    : `${xp.toLocaleString('en-US')} / ${hi.toLocaleString('en-US')}`,
            );
        },
    });
}

/**
 * The stats card: members, place by trophies, and the leader (their face in the icon's place). Each line's label
 * keeps to the room its value leaves, so a long name never runs into it.
 */
function statsCard(parts: Part[], b: Box, g: GuildSummary, tall: boolean): void {
    parts.push({
        draw: (ctx, t) => {
            glassPanel(ctx, b.x, b.y, b.w, b.h, 30);
            const rows: [string, string][] = [
                ['Members', `${g.members} / ${g.cap}`],
                ['Guild Rank', `#${g.rank}`],
                ['Leader', g.leader.name],
            ];
            const rh = (b.h - 20) / 3,
                size = rh * 0.42,
                left = b.x + 110,
                right = b.x + b.w - 30;
            rows.forEach(([k, val], i) => {
                const y = b.y + 10 + i * rh,
                    cy = y + rh / 2;
                if (i) {
                    ctx.fillStyle = 'rgba(214,204,250,0.15)';
                    ctx.fillRect(b.x + 20, y, b.w - 40, 2);
                }
                if (i === 2)
                    medal(
                        ctx,
                        { rank: 0, name: val, avatar: g.leader.avatar, trophies: 0, me: false },
                        b.x + 60,
                        cy,
                        rh * 0.36,
                        TONES[0],
                        t,
                        true,
                    );
                else statIcon(ctx, i, b.x + 60, cy, i === 0 ? size * 1.25 : size);
                // The value takes what it needs (up to most of the room), the label what's left of it.
                ctx.font = `900 ${size}px ${SANS}`;
                const room = right - left - 24,
                    vw = Math.min(ctx.measureText(val).width, room * (tall ? 0.62 : 0.58));
                ctx.font = `700 ${size}px ${SANS}`;
                const kw = Math.min(ctx.measureText(k).width, room - vw);
                text(ctx, k, left, cy + rh * 0.16, size, '#ffffff', 'left', kw, 700);
                text(ctx, val, right, cy + rh * 0.16, size, '#ffe27a', 'right', vw, 900);
            });
        },
    });
}

/** The notice board: its text (or the page's input over it while it's being written), and edit or save and cancel. */
function noticePanel(parts: Part[], b: Box, v: GuildView, canEdit: boolean): void {
    const editing = v.editingNotice;
    parts.push({
        draw: (ctx, t) => {
            frameGlow(ctx, b, 30, t);
            text(ctx, '★ GUILD NOTICE', b.x + 30, b.y + 64, 42, '#ffe27a', 'left', b.w - 200, 900);
        },
    });
    const inner = { x: b.x + 26, y: b.y + 96, w: b.w - 52, h: b.h - 122 };
    if (editing) {
        parts.push({ id: 'field:notice', box: inner, draw: hidden });
        parts.push({
            draw: ctx => {
                ctx.fillStyle = '#12082a';
                roundRect(ctx, inner.x, inner.y, inner.w, inner.h, 20);
                ctx.fill();
                ctx.strokeStyle = 'rgba(255,212,92,0.8)';
                ctx.lineWidth = 3;
                ctx.stroke();
                if (v.live !== 'notice')
                    paragraph(ctx, v.fields.notice ?? '', inner.x + 30, inner.y + 50, inner.w - 60, inner.h - 60, 36);
            },
        });
        const save = { x: b.x + b.w - 330, y: b.y + 20, w: 140, h: 64 },
            cancel = { x: b.x + b.w - 175, y: b.y + 20, w: 150, h: 64 };
        parts.push({
            id: 'notice:save',
            box: save,
            focus: true,
            draw: (ctx, t, on) => button(ctx, save, 'SAVE', true, on, t),
        });
        parts.push({
            id: 'notice:cancel',
            box: cancel,
            focus: true,
            draw: (ctx, t, on) => button(ctx, cancel, 'CANCEL', false, on, t),
        });
        return;
    }
    parts.push({
        draw: ctx => {
            ctx.fillStyle = 'rgba(12,4,28,0.6)';
            roundRect(ctx, inner.x, inner.y, inner.w, inner.h, 20);
            ctx.fill();
            ctx.strokeStyle = 'rgba(214,170,255,0.35)';
            ctx.lineWidth = 2;
            ctx.stroke();
            paragraph(
                ctx,
                (v.mine?.notice ?? '').trim() === '' ? 'No notice yet.' : v.mine!.notice,
                inner.x + 30,
                inner.y + 56,
                inner.w - 60,
                inner.h - 60,
                36,
            );
        },
    });
    if (canEdit) {
        const edit = { x: b.x + b.w - 100, y: b.y + 18, w: 74, h: 66 };
        parts.push({ id: 'act:announce', box: edit, draw: ctx => roundButton(ctx, edit, 'edit') });
    }
}

/** Guild activity: the week's quests, the Guild War, and the guild's place, each a line that opens its page. */
function activityPanel(parts: Part[], b: Box, v: GuildView): void {
    const g = v.mine!;
    parts.push({
        draw: (ctx, t) => {
            frameGlow(ctx, b, 30, t);
            text(ctx, 'GUILD ACTIVITY', b.x + 100, b.y + 64, 42, '#ffe27a', 'left', b.w - 120, 900);
            questIcon(ctx, 'wins', b.x + 60, b.y + 50, 30, false);
        },
    });
    const done = g.quests.filter(q => q.done).length;
    const lines: [string, string, string, string, string][] = [
        [
            'go:quests',
            'Guild Quest',
            done === g.quests.length ? 'All done!' : `${done}/${g.quests.length} done`,
            done === g.quests.length ? '#c8f55a' : '#5be35b',
            'quest',
        ],
        ['go:war', 'Guild War', `#${g.warRank} · ends ${until(g.weekEnds)}`, '#ffb0d8', 'war'],
        ['go:ranking', 'Guild Ranking', `#${g.rank}`, '#ffe27a', 'crown'],
    ];
    const lh = Math.min(110, (b.h - 110) / 3 - 12);
    lines.forEach(([id, label, status, color, icon], i) => {
        const r = { x: b.x + 26, y: b.y + 100 + i * (lh + 12), w: b.w - 52, h: lh };
        parts.push({
            id,
            box: r,
            focus: true,
            draw: (ctx, _t, on) => {
                ctx.fillStyle = on ? 'rgba(255,212,92,0.16)' : 'rgba(12,4,28,0.55)';
                roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2);
                ctx.fill();
                ctx.strokeStyle = on ? 'rgba(255,212,92,0.9)' : 'rgba(214,170,255,0.4)';
                ctx.lineWidth = 3;
                ctx.stroke();
                if (icon === 'quest') questIcon(ctx, 'wins', r.x + 55, r.y + r.h / 2, r.h * 0.44, false);
                else if (icon === 'war') swordsIcon(ctx, r.x + 55, r.y + r.h / 2, r.h * 0.66);
                else statIcon(ctx, 1, r.x + 55, r.y + r.h / 2, r.h * 0.37);
                text(ctx, label, r.x + 110, r.y + r.h * 0.63, r.h * 0.38, '#ffffff', 'left', r.w * 0.4, 800);
                text(ctx, status, r.x + r.w - 80, r.y + r.h * 0.63, r.h * 0.34, color, 'right', r.w * 0.45, 900);
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.moveTo(r.x + r.w - 50, r.y + r.h * 0.34);
                ctx.lineTo(r.x + r.w - 30, r.y + r.h / 2);
                ctx.lineTo(r.x + r.w - 50, r.y + r.h * 0.66);
                ctx.closePath();
                ctx.fill();
            },
        });
    });
}

/** The ⋯ menu over a line: its items, the lit one gold, the dangerous ones pink. */
function menuParts(parts: Part[], v: GuildView): void {
    const menu = v.menu!;
    const anchor = parts.find(p => p.id === `more:${menu.line}`)?.box;
    if (!anchor) return;
    const w = 440,
        ih = 82;
    const x = anchor.x + anchor.w - w,
        y = anchor.y + anchor.h + 10;
    const all = { x: x - 10, y: y - 10, w: w + 20, h: menu.items.length * ih + 20 };
    parts.push({
        draw: ctx => {
            glassPanel(ctx, all.x, all.y, all.w, all.h, 26);
            ctx.strokeStyle = goldGradient(ctx, all.y, all.y + all.h);
            ctx.lineWidth = 4;
            roundRect(ctx, all.x, all.y, all.w, all.h, 26);
            ctx.stroke();
        },
    });
    menu.items.forEach((label, i) => {
        const b = { x, y: y + i * ih, w, h: ih };
        parts.push({
            id: `menu:${i}`,
            box: b,
            draw: ctx => {
                const on = i === menu.index;
                if (on) {
                    ctx.fillStyle = 'rgba(255,212,92,0.25)';
                    roundRect(ctx, b.x, b.y + 4, b.w, b.h - 8, (b.h - 8) / 2);
                    ctx.fill();
                }
                const danger = /REMOVE|LEAVE|SURE/.test(label);
                text(
                    ctx,
                    label,
                    b.x + 30,
                    b.y + b.h * 0.64,
                    b.h * 0.4,
                    danger ? '#ff9db0' : on ? '#ffe27a' : '#ffffff',
                    'left',
                    b.w - 50,
                    800,
                );
            },
        });
    });
}

// ---- drawing helpers -----------------------------------------------------------------------------------------------

/** Text at (x, y) in `size` units, coloured, aligned, squeezed into `maxW`, at `weight`. */
function text(
    ctx: CanvasRenderingContext2D,
    s: string,
    x: number,
    y: number,
    size: number,
    color: string,
    align: CanvasTextAlign,
    maxW: number,
    weight = 700,
): void {
    ctx.textAlign = align;
    ctx.font = `${weight} ${size}px ${SANS}`;
    ctx.fillStyle = color;
    ctx.fillText(s, x, y, Math.max(1, maxW));
}

/** Lines of text wrapped to `w`, from (x, y), at most as many as fit `h`. */
function paragraph(
    ctx: CanvasRenderingContext2D,
    s: string,
    x: number,
    y: number,
    w: number,
    h: number,
    size: number,
): void {
    ctx.font = `700 ${size}px ${SANS}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#efe6ff';
    const lines: string[] = [];
    for (const para of s.split('\n')) {
        let line = '';
        for (const word of para.split(' ')) {
            const tryLine = line ? `${line} ${word}` : word;
            if (ctx.measureText(tryLine).width > w && line) {
                lines.push(line);
                line = word;
            } else line = tryLine;
        }
        lines.push(line);
    }
    const lh = size * 1.35,
        max = Math.max(1, Math.floor(h / lh));
    lines.slice(0, max).forEach((l, i) => ctx.fillText(l, x, y + i * lh, w));
}

/** A glass panel with a gold edge over `b`, its edge catching the light now and then. */
function frame(ctx: CanvasRenderingContext2D, b: Box, r: number, t: number, phase: number): void {
    glassPanel(ctx, b.x, b.y, b.w, b.h, r);
    const trace = () => roundRect(ctx, b.x - 6, b.y - 6, b.w + 12, b.h + 12, r + 6);
    trace();
    ctx.strokeStyle = goldGradient(ctx, b.y, b.y + b.h);
    ctx.lineWidth = 5;
    ctx.stroke();
    shine(ctx, trace, b.x - 6, b.y - 6, b.w + 12, b.h + 12, t, phase, 8);
}

/** A glass panel ringed in a soft pink-gold glow (the notice and activity panels). */
function frameGlow(ctx: CanvasRenderingContext2D, b: Box, r: number, t: number): void {
    ctx.save();
    ctx.shadowColor = 'rgba(255,160,90,0.45)';
    ctx.shadowBlur = 24;
    glassPanel(ctx, b.x, b.y, b.w, b.h, r);
    ctx.restore();
    const trace = () => roundRect(ctx, b.x, b.y, b.w, b.h, r);
    trace();
    ctx.strokeStyle = goldGradient(ctx, b.y, b.y + b.h);
    ctx.lineWidth = 4;
    ctx.stroke();
    shine(ctx, trace, b.x, b.y, b.w, b.h, t, b.x * 0.003, 7);
}

/** A page tab: Profile's capsule, gold for the page showing, its icon and name, and a red badge with a count. */
function navTab(
    ctx: CanvasRenderingContext2D,
    b: Box,
    label: string,
    on: boolean,
    t: number,
    tall: boolean,
    badge: number,
): void {
    capsuleTab(ctx, b.x, b.y, b.w, b.h, on, t);
    const ink = on ? '#2a0f04' : '#ffffff';
    navIcon(ctx, label, b.x + b.h * (tall ? 0.5 : 0.62), b.y + b.h / 2, b.h * 0.42, on ? '#2a0f04' : '#ffe27a');
    const size = b.h * (tall ? 0.33 : 0.36);
    text(
        ctx,
        label,
        b.x + b.h * (tall ? 0.9 : 1.12),
        b.y + b.h * 0.5 + size * 0.36,
        size,
        ink,
        'left',
        b.w - b.h * (tall ? 1.05 : 1.35),
        900,
    );
    if (badge > 0) {
        const d = b.h * 0.42,
            cx = b.x + b.w - d * 0.4,
            cy = b.y + d * 0.35;
        ctx.fillStyle = '#e8304a';
        ctx.beginPath();
        ctx.arc(cx, cy, d / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = d * 0.08;
        ctx.stroke();
        text(ctx, badge > 9 ? '9+' : String(badge), cx, cy + d * 0.22, d * 0.62, '#ffffff', 'center', d, 900);
    }
}

/** A button: Profile's capsule (gold or violet), its word, lit by the keyboard, and dim when `dead`. */
function button(
    ctx: CanvasRenderingContext2D,
    b: Box,
    label: string,
    gold: boolean,
    on: boolean,
    t: number,
    dim = false,
): void {
    ctx.save();
    if (dim) ctx.globalAlpha = 0.7;
    if (on) {
        ctx.strokeStyle = 'rgba(255,214,255,0.9)';
        ctx.lineWidth = 8;
        roundRect(ctx, b.x - 8, b.y - 8, b.w + 16, b.h + 16, (b.h + 16) / 2);
        ctx.stroke();
    }
    capsuleTab(ctx, b.x, b.y, b.w, b.h, gold, t);
    text(
        ctx,
        label,
        b.x + b.w / 2,
        b.y + b.h * 0.64,
        b.h * 0.38,
        gold ? '#2a0f04' : '#ffffff',
        'center',
        b.w - b.h * 0.6,
        900,
    );
    ctx.restore();
}

/** A small round gold-edged button with a ⋯ or a pencil. */
function roundButton(ctx: CanvasRenderingContext2D, b: Box, kind: 'more' | 'edit'): void {
    ctx.fillStyle = '#1a0b36';
    roundRect(ctx, b.x, b.y, b.w, b.h, Math.min(b.w, b.h) / 2.4);
    ctx.fill();
    ctx.strokeStyle = goldGradient(ctx, b.y, b.y + b.h);
    ctx.lineWidth = 4;
    ctx.stroke();
    const cx = b.x + b.w / 2,
        cy = b.y + b.h / 2,
        s = b.h * 0.5;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffe27a';
    if (kind === 'more')
        for (const dx of [-1, 0, 1]) {
            ctx.beginPath();
            ctx.arc(cx + dx * s * 0.36, cy, s * 0.11, 0, Math.PI * 2);
            ctx.fill();
        }
    else {
        ctx.lineWidth = s * 0.12;
        ctx.strokeRect(cx - s * 0.45, cy - s * 0.35, s * 0.8, s * 0.8);
        ctx.beginPath();
        ctx.moveTo(cx - s * 0.1, cy + s * 0.1);
        ctx.lineTo(cx + s * 0.5, cy - s * 0.5);
        ctx.stroke();
    }
}

/** A dark gold-edged pill with words on it (a level). */
function pill(ctx: CanvasRenderingContext2D, b: Box, s: string): void {
    ctx.fillStyle = '#12082a';
    roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
    ctx.fill();
    ctx.strokeStyle = goldGradient(ctx, b.y, b.y + b.h);
    ctx.lineWidth = Math.max(3, b.h * 0.06);
    ctx.stroke();
    text(ctx, s, b.x + b.w / 2, b.y + b.h * 0.68, b.h * 0.5, '#ffe27a', 'center', b.w - 16, 900);
}

/** A gold progress bar over `b`, `k` full (0 to 1), with words on it. */
function progress(ctx: CanvasRenderingContext2D, b: Box, k: number, s: string): void {
    ctx.fillStyle = '#12082a';
    roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
    ctx.fill();
    const f = Math.max(0, Math.min(1, k));
    if (f > 0) {
        const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
        g.addColorStop(0, '#fff3b0');
        g.addColorStop(0.5, '#ffc93c');
        g.addColorStop(1, '#d88a10');
        ctx.fillStyle = g;
        roundRect(ctx, b.x + 4, b.y + 4, Math.max(b.h - 8, (b.w - 8) * f), b.h - 8, (b.h - 8) / 2);
        ctx.fill();
    }
    roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
    ctx.strokeStyle = 'rgba(214,170,255,0.8)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.font = `900 ${b.h * 0.56}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = b.h * 0.12;
    ctx.strokeStyle = 'rgba(42,15,4,0.85)';
    ctx.strokeText(s, b.x + b.w / 2, b.y + b.h * 0.7, b.w - 20);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(s, b.x + b.w / 2, b.y + b.h * 0.7, b.w - 20);
    ctx.restore();
}

/** A text box over `b`, a magnifier for a search, showing `s` (or a hint while it's empty). */
function inputBox(ctx: CanvasRenderingContext2D, b: Box, s: string, hint: string, search: boolean): void {
    ctx.fillStyle = '#12082a';
    roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(214,170,255,0.75)';
    ctx.lineWidth = 3;
    ctx.stroke();
    let x = b.x + b.h * 0.45;
    if (search) {
        const r = b.h * 0.17,
            cx = x + r,
            cy = b.y + b.h * 0.46;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = b.h * 0.06;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.moveTo(cx + r * 0.75, cy + r * 0.75);
        ctx.lineTo(cx + r * 1.7, cy + r * 1.7);
        ctx.stroke();
        x += r * 2 + b.h * 0.3;
    }
    text(
        ctx,
        s || hint,
        x,
        b.y + b.h * 0.64,
        b.h * 0.4,
        s ? '#ffffff' : 'rgba(224,214,255,0.55)',
        'left',
        b.x + b.w - x - b.h * 0.4,
        700,
    );
}

/** A dropdown's button: what it's set to and a ▼ (a press steps to the next choice). */
function dropdown(ctx: CanvasRenderingContext2D, b: Box, s: string, on: boolean): void {
    ctx.fillStyle = on ? '#2e1658' : '#1a0b36';
    roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
    ctx.fill();
    ctx.strokeStyle = goldGradient(ctx, b.y, b.y + b.h);
    ctx.lineWidth = on ? 6 : 4;
    ctx.stroke();
    text(ctx, s, b.x + (b.w - b.h * 0.6) / 2, b.y + b.h * 0.62, b.h * 0.34, '#ffffff', 'center', b.w - b.h * 1.2, 900);
    const ax = b.x + b.w - b.h * 0.55,
        ay = b.y + b.h / 2;
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath();
    ctx.moveTo(ax - b.h * 0.14, ay - b.h * 0.07);
    ctx.lineTo(ax + b.h * 0.14, ay - b.h * 0.07);
    ctx.lineTo(ax, ay + b.h * 0.1);
    ctx.closePath();
    ctx.fill();
}

/** A list line's glass: every other one lighter, the keyboard's ringed in pink light. */
function rowGlass(ctx: CanvasRenderingContext2D, b: Box, i: number, on: boolean, t: number): void {
    if (on) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,150,255,0.3)';
        ctx.lineWidth = 16 + 4 * Math.sin(t * 5);
        roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
        ctx.stroke();
        ctx.restore();
    }
    ctx.fillStyle = i % 2 ? 'rgba(130,70,230,0.28)' : 'rgba(40,16,86,0.55)';
    roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
    ctx.fill();
    if (on) {
        ctx.strokeStyle = 'rgba(255,214,255,0.95)';
        ctx.lineWidth = 4;
        ctx.stroke();
    }
}

/** A person on a line: their face, name, level and a line about them (in a colour), up to `end`. */
function person(
    ctx: CanvasRenderingContext2D,
    b: Box,
    name: string,
    avatar: string,
    level: number,
    status: string,
    color: string,
    role: string | null,
    tall: boolean,
    t: number,
    end: number,
): void {
    const r = b.h * 0.4,
        cx = b.x + 30 + r,
        cy = b.y + b.h / 2;
    medal(
        ctx,
        { rank: 0, name, avatar, trophies: 0, me: false },
        cx,
        cy,
        r,
        TONES[role === 'officer' ? 1 : 0],
        t,
        true,
    );
    const nx = cx + r + 26;
    if (tall) {
        text(ctx, name, nx, b.y + b.h * 0.44, b.h * 0.32, '#ffffff', 'left', end - nx - 20, 800);
        text(ctx, `Lv. ${level} · ${status}`, nx, b.y + b.h * 0.78, b.h * 0.24, color, 'left', end - nx - 20, 800);
        return;
    }
    text(ctx, name, nx, cy + b.h * 0.14, b.h * 0.4, '#ffffff', 'left', b.w * 0.22, 800);
    pill(ctx, { x: b.x + b.w * 0.33, y: cy - b.h * 0.27, w: 150, h: b.h * 0.54 }, `Lv. ${level}`);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(b.x + b.w * 0.33 + 190, cy, b.h * 0.12, 0, Math.PI * 2);
    ctx.fill();
    text(
        ctx,
        status,
        b.x + b.w * 0.33 + 220,
        cy + b.h * 0.12,
        b.h * 0.32,
        color,
        'left',
        end - (b.x + b.w * 0.33 + 220) - 20,
        800,
    );
}

/** A member's line: face, name with their role's badge, level, where they are, trophies and the XP they've brought. */
function memberLine(
    ctx: CanvasRenderingContext2D,
    b: Box,
    p: GuildMember,
    tall: boolean,
    t: number,
    end: number,
): void {
    const where = {
        online: ['Online', '#5be35b'],
        lobby: ['In Lobby', '#ffd45c'],
        match: ['In Match', '#ffd45c'],
        offline: [`Offline (${ago(p.seen)})`, '#b9a8d8'],
    }[p.status];
    person(ctx, b, p.name, p.avatar, p.level, where[0], where[1], p.role, tall, t, tall ? end : b.x + b.w * 0.62);
    if (p.role !== 'member') {
        const r = b.h * 0.4;
        const bx = b.x + 30 + r * 1.8,
            by = b.y + b.h * 0.22;
        emblem(ctx, p.role === 'leader' ? 6 : 4, bx, by, b.h * 0.42, t);
    }
    if (tall) return;
    const cy = b.y + b.h / 2;
    drawTrophy(ctx, b.x + b.w * 0.66, cy, b.h * 0.4);
    text(
        ctx,
        p.trophies.toLocaleString('en-US'),
        b.x + b.w * 0.66 + 34,
        cy + b.h * 0.13,
        b.h * 0.34,
        '#ffe9a0',
        'left',
        170,
        900,
    );
    text(
        ctx,
        `+${p.contributed.toLocaleString('en-US')} XP`,
        end - 30,
        cy + b.h * 0.13,
        b.h * 0.3,
        '#d8b8ff',
        'right',
        230,
        800,
    );
}

/** A guild's line in the list: its place (a laurelled medal for the top three), banner, name and tag, level, members, trophies. */
function guildLine(
    ctx: CanvasRenderingContext2D,
    b: Box,
    g: GuildSummary,
    on: boolean,
    k: number,
    tall: boolean,
    t: number,
    end: number,
    status?: string,
): void {
    rowGlass(ctx, b, k, on, t);
    const cy = b.y + b.h / 2;
    const rx = b.x + (tall ? 60 : 80);
    if (g.rank <= 3) {
        const tone = TONES[g.rank - 1];
        ctx.fillStyle = tone[1];
        ctx.beginPath();
        ctx.arc(rx, cy, b.h * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = tone[2];
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.font = `${b.h * 0.4}px ${ARCADE}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#2a1006';
        ctx.fillText(String(g.rank), rx, cy + b.h * 0.15);
    } else pill(ctx, { x: rx - 50, y: cy - b.h * 0.24, w: 100, h: b.h * 0.48 }, String(g.rank));
    const bw = b.h * 0.8;
    drawBanner(ctx, g.banner, rx + (tall ? 60 : 80), b.y + 2, bw, b.h - 4, t);
    const nx = rx + (tall ? 60 : 80) + bw + 20;
    text(
        ctx,
        g.name,
        nx,
        b.y + b.h * 0.46,
        b.h * (tall ? 0.3 : 0.36),
        '#ffffff',
        'left',
        tall ? end - nx - 10 : b.w * 0.24,
        800,
    );
    text(
        ctx,
        status ?? `[${g.tag}]`,
        nx,
        b.y + b.h * 0.82,
        b.h * (tall ? 0.24 : 0.28),
        '#e2ccff',
        'left',
        tall ? end - nx - 10 : b.w * 0.24,
        700,
    );
    if (tall) return;
    pill(ctx, { x: b.x + b.w * 0.45, y: cy - b.h * 0.25, w: 150, h: b.h * 0.5 }, `Lv. ${g.level}`);
    statIcon(ctx, 0, b.x + b.w * 0.58, cy, b.h * 0.38);
    text(
        ctx,
        `${g.members} / ${g.cap}`,
        b.x + b.w * 0.58 + 40,
        cy + b.h * 0.13,
        b.h * 0.34,
        '#ffffff',
        'left',
        170,
        800,
    );
    drawTrophy(ctx, b.x + b.w * 0.71, cy, b.h * 0.42);
    text(
        ctx,
        g.trophies.toLocaleString('en-US'),
        b.x + b.w * 0.71 + 36,
        cy + b.h * 0.13,
        b.h * 0.34,
        '#ffe9a0',
        'left',
        end - (b.x + b.w * 0.71 + 36) - 16,
        900,
    );
}

/** An option on the banner builder: a little banner showing that choice, ringed gold when chosen, padlocked if locked. */
function optionTile(
    ctx: CanvasRenderingContext2D,
    b: Box,
    key: keyof GuildBanner,
    i: number,
    chosen: boolean,
    locked: boolean,
    draft: GuildBanner,
    t: number,
): void {
    ctx.fillStyle = chosen ? 'rgba(255,212,92,0.18)' : 'rgba(12,4,28,0.6)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 16);
    ctx.fill();
    ctx.strokeStyle = chosen ? '#ffd45c' : 'rgba(214,170,255,0.4)';
    ctx.lineWidth = chosen ? 5 : 2;
    ctx.stroke();
    ctx.save();
    if (locked) ctx.globalAlpha = 0.35;
    const pad = 8;
    if (key === 'color') {
        const [a, c] = BANNER_COLORS[i];
        const g = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
        g.addColorStop(0, a);
        g.addColorStop(1, c);
        ctx.fillStyle = g;
        roundRect(ctx, b.x + pad, b.y + pad, b.w - 2 * pad, b.h - 2 * pad, 12);
        ctx.fill();
    } else if (key === 'emblem') emblem(ctx, i, b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) * 0.62, t);
    else
        drawBanner(
            ctx,
            { ...draft, [key]: i, emblem: key === 'shape' ? 0 : draft.emblem },
            b.x + pad,
            b.y + pad,
            b.w - 2 * pad,
            b.h - 2 * pad,
            t,
        );
    ctx.restore();
    if (locked) {
        drawPadlock(ctx, b.x + b.w / 2, b.y + b.h * 0.42, b.h * 0.4);
        text(ctx, `Lv. ${frameLevel(i)}`, b.x + b.w / 2, b.y + b.h * 0.85, b.h * 0.18, '#ffe27a', 'center', b.w, 900);
    }
}

/** A banner with a soft glow behind it. */
function bannerGlow(ctx: CanvasRenderingContext2D, banner: GuildBanner, b: Box, t: number): void {
    const glow = ctx.createRadialGradient(
        b.x + b.w / 2,
        b.y + b.h * 0.45,
        10,
        b.x + b.w / 2,
        b.y + b.h * 0.45,
        b.w * 0.75,
    );
    glow.addColorStop(0, 'rgba(255,200,120,0.35)');
    glow.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(b.x - b.w * 0.3, b.y - b.h * 0.1, b.w * 1.6, b.h * 1.2);
    drawBanner(ctx, banner, b.x, b.y, b.w, b.h, t);
}

/** An action card on Home: a glass card with its icon over its name, ringed gold when lit, dim when it can't be used. */
function actionCard(
    ctx: CanvasRenderingContext2D,
    b: Box,
    label: string,
    icon: string,
    live: boolean,
    on: boolean,
    t: number,
): void {
    ctx.save();
    if (!live) ctx.globalAlpha = 0.6;
    glassPanel(ctx, b.x, b.y, b.w, b.h, 26);
    const trace = () => roundRect(ctx, b.x, b.y, b.w, b.h, 26);
    trace();
    ctx.strokeStyle = on ? '#ffd45c' : 'rgba(255,205,110,0.7)';
    ctx.lineWidth = on ? 6 : 3;
    ctx.stroke();
    if (live) shine(ctx, trace, b.x, b.y, b.w, b.h, t, b.x * 0.004, 7);
    actionIcon(ctx, icon, b.x + b.w / 2, b.y + b.h * 0.4, b.h * 0.48);
    text(ctx, label, b.x + b.w / 2, b.y + b.h * 0.86, b.h * 0.22, '#ffffff', 'center', b.w - 16, 800);
    ctx.restore();
}

/** A line or two in place of a page (loading, or no server). */
function message(ctx: CanvasRenderingContext2D, s: string, m: Box, tall: boolean): void {
    const cx = m.x + m.w / 2,
        cy = m.y + m.h * 0.45;
    ctx.save();
    ctx.globalAlpha = 0.4;
    emblem(ctx, 0, cx, cy - 170, 160, 0);
    ctx.restore();
    s.split('\n').forEach((l, i) =>
        text(
            ctx,
            l,
            cx,
            cy + 20 + i * 70,
            i ? (tall ? 36 : 42) : tall ? 48 : 56,
            i ? '#efe6ff' : '#ffe27a',
            'center',
            m.w - 80,
            i ? 700 : 900,
        ),
    );
}

/** A line in place of a list with nothing in it. */
function emptyLine(ctx: CanvasRenderingContext2D, s: string, rows: Box[], tall: boolean): void {
    const r = rows[0],
        last = rows[rows.length - 1];
    text(ctx, s, r.x + r.w / 2, (r.y + last.y + last.h) / 2, tall ? 38 : 46, '#e2ccff', 'center', r.w - 40, 800);
}

/** The page numbers to show for page `p` of `n`: the first, the last, and those near p (−1 for a gap). */
function pageNumbers(p: number, n: number): number[] {
    const out: number[] = [];
    for (let i = 1; i <= n; i++) if (i === 1 || i === n || Math.abs(i - p) <= 2) out.push(i);
    return out.flatMap((x, i) => (i && x - out[i - 1] > 1 ? [-1, x] : [x]));
}

/** How long ago `iso` was, briefly. */
function ago(iso: string): string {
    const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
}

/** How long until `iso`, briefly: 2d 18h, 5h 12m, 9m. */
function until(iso: string): string {
    const s = Math.max(0, (Date.parse(iso) - Date.now()) / 1000);
    const d = Math.floor(s / 86400),
        h = Math.floor((s % 86400) / 3600),
        m = Math.floor((s % 3600) / 60);
    return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
}

// ---- icons ---------------------------------------------------------------------------------------------------------

/** A page tab's icon `s` across centred on (x, y), by the tab's name. */
function navIcon(ctx: CanvasRenderingContext2D, label: string, x: number, y: number, s: number, ink: string): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 20, s / 20);
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const k = label.toUpperCase();
    if (k.includes('SKILL')) {
        // A little tree: a trunk splitting into two branches, a node at each end.
        ctx.beginPath();
        ctx.moveTo(-8, 0);
        ctx.lineTo(-1, 0);
        ctx.moveTo(-1, -7);
        ctx.lineTo(-1, 7);
        ctx.moveTo(-1, -7);
        ctx.lineTo(6, -7);
        ctx.moveTo(-1, 7);
        ctx.lineTo(6, 7);
        ctx.stroke();
        for (const [px, py] of [
            [-8, 0],
            [7, -7],
            [7, 7],
        ]) {
            ctx.beginPath();
            ctx.arc(px, py, 3.2, 0, Math.PI * 2);
            ctx.fill();
        }
    } else if (k.includes('HOME')) {
        ctx.beginPath();
        ctx.moveTo(-10, -1);
        ctx.lineTo(0, -10);
        ctx.lineTo(10, -1);
        ctx.lineTo(7, -1);
        ctx.lineTo(7, 9);
        ctx.lineTo(2, 9);
        ctx.lineTo(2, 3);
        ctx.lineTo(-2, 3);
        ctx.lineTo(-2, 9);
        ctx.lineTo(-7, 9);
        ctx.lineTo(-7, -1);
        ctx.closePath();
        ctx.fill();
    } else if (k.includes('MEMBER') || k.includes('LIST')) {
        for (const [px, sc] of [
            [-6, 0.8],
            [6, 0.8],
            [0, 1],
        ] as const) {
            ctx.beginPath();
            ctx.arc(px, -4, 3.4 * sc, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(px, 6, 6 * sc, 4.6 * sc, 0, Math.PI, 0);
            ctx.fill();
        }
    } else if (k.includes('RANK')) {
        ctx.restore();
        drawTrophy(ctx, x, y, s * 1.1);
        return;
    } else if (k.includes('QUEST')) {
        ctx.strokeRect(-7, -8, 14, 16);
        for (const yy of [-3, 1, 5]) {
            ctx.beginPath();
            ctx.moveTo(-4, yy);
            ctx.lineTo(4, yy);
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.ellipse(-7, -8, 3, 2, 0, 0, Math.PI * 2);
        ctx.ellipse(7, 8, 3, 2, 0, 0, Math.PI * 2);
        ctx.fill();
    } else if (k.includes('BENEFIT') || k.includes('GIFT')) {
        ctx.fillRect(-8, -3, 16, 11);
        ctx.fillRect(-9, -7, 18, 4);
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(-1.4, -7, 2.8, 15);
    } else if (k.includes('SETTING')) {
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
            const a = (i * Math.PI) / 8,
                r = i % 2 ? 7 : 9.5;
            ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
    } else if (k.includes('CREATE')) {
        ctx.beginPath();
        ctx.moveTo(-7, 10);
        ctx.lineTo(-7, -9);
        ctx.lineTo(6, -5);
        ctx.lineTo(-7, -1);
        ctx.stroke();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(6, 3);
        ctx.lineTo(6, 11);
        ctx.moveTo(2, 7);
        ctx.lineTo(10, 7);
        ctx.stroke();
    } else if (k.includes('REQUEST')) {
        ctx.strokeRect(-9, -6, 18, 13);
        ctx.beginPath();
        ctx.moveTo(-9, -6);
        ctx.lineTo(0, 2);
        ctx.lineTo(9, -6);
        ctx.stroke();
    } else if (k.includes('BANNER')) {
        ctx.beginPath();
        ctx.moveTo(-6, -9);
        ctx.lineTo(6, -9);
        ctx.lineTo(6, 9);
        ctx.lineTo(0, 4);
        ctx.lineTo(-6, 9);
        ctx.closePath();
        ctx.fill();
    } else if (k.includes('EMBLEM')) {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const a = (i * Math.PI) / 5 - Math.PI / 2,
                r = i % 2 ? 4 : 10;
            ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
    } else if (k.includes('FRAME')) ctx.strokeRect(-8, -8, 16, 16);
    else if (k.includes('PATTERN')) {
        for (const d of [-6, 0, 6]) {
            ctx.beginPath();
            ctx.moveTo(d - 4, 8);
            ctx.lineTo(d + 4, -8);
            ctx.stroke();
        }
    } else {
        // Colour: a palette.
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'destination-out';
        for (const [dx, dy] of [
            [-4, -3],
            [2, -5],
            [5, 1],
        ]) {
            ctx.beginPath();
            ctx.arc(dx, dy, 1.8, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.restore();
}

/** An action card's icon `s` across centred on (x, y): a horn, a chat bubble, a gift or a shield. */
function actionIcon(ctx: CanvasRenderingContext2D, kind: string, x: number, y: number, s: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 24, s / 24);
    const g = ctx.createLinearGradient(0, -12, 0, 12);
    g.addColorStop(0, '#fff4c0');
    g.addColorStop(0.5, '#f2b53a');
    g.addColorStop(1, '#a8600e');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#3a1a06';
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (kind === 'horn') {
        ctx.moveTo(-10, -4);
        ctx.lineTo(4, -11);
        ctx.lineTo(4, 11);
        ctx.lineTo(-10, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.rect(-13, -4, 4, 8);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#ffe9a0';
        ctx.lineWidth = 2;
        for (const r of [5, 9]) {
            ctx.beginPath();
            ctx.arc(5, 0, r, -0.6, 0.6);
            ctx.stroke();
        }
    } else if (kind === 'chat') {
        ctx.ellipse(-2, -2, 11, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(5, 5, 8, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#3a1a06';
        for (const dx of [1, 5, 9]) {
            ctx.beginPath();
            ctx.arc(dx, 5, 1.1, 0, Math.PI * 2);
            ctx.fill();
        }
    } else if (kind === 'gift') {
        ctx.rect(-10, -3, 20, 14);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.rect(-12, -8, 24, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e8304a';
        ctx.fillRect(-2, -8, 4, 19);
        ctx.beginPath();
        ctx.ellipse(-4, -11, 4, 2.4, -0.5, 0, Math.PI * 2);
        ctx.ellipse(4, -11, 4, 2.4, 0.5, 0, Math.PI * 2);
        ctx.fill();
    } else {
        ctx.moveTo(0, -12);
        ctx.lineTo(10, -8);
        ctx.quadraticCurveTo(10, 6, 0, 12);
        ctx.quadraticCurveTo(-10, 6, -10, -8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#3a1a06';
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const a = (i * Math.PI) / 5 - Math.PI / 2,
                r = i % 2 ? 2.4 : 5.5;
            ctx.lineTo(Math.cos(a) * r, -1 + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();
}

/** A stats line's icon: people (members), a trophy (rank) or a flag (the leader). */
function statIcon(ctx: CanvasRenderingContext2D, i: number, x: number, y: number, s: number): void {
    if (i === 1) {
        drawTrophy(ctx, x, y, s * 1.2);
        return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 20, s / 20);
    ctx.fillStyle = '#ffd45c';
    if (i === 0) navIcon(ctx, 'MEMBERS', 0, 0, 20, '#ffd45c');
    else {
        ctx.fillRect(-8, -10, 2.4, 20);
        ctx.beginPath();
        ctx.moveTo(-6, -10);
        ctx.quadraticCurveTo(0, -6, 8, -9);
        ctx.lineTo(8, 1);
        ctx.quadraticCurveTo(0, 4, -6, 0);
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();
}

/** A quest's icon `s` across: a calendar (wins), a trophy (trophies) or an hourglass (Endless), gold or green when done. */
function questIcon(ctx: CanvasRenderingContext2D, code: string, x: number, y: number, s: number, done: boolean): void {
    if (code === 'trophies') {
        drawTrophy(ctx, x, y, s * 1.2);
        return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 24, s / 24);
    ctx.fillStyle = done ? '#c8f55a' : '#ffd45c';
    ctx.strokeStyle = '#3a1a06';
    ctx.lineWidth = 1.4;
    if (code === 'endless') {
        ctx.beginPath();
        ctx.moveTo(-8, -11);
        ctx.lineTo(8, -11);
        ctx.lineTo(0, 0);
        ctx.lineTo(8, 11);
        ctx.lineTo(-8, 11);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    } else {
        ctx.beginPath();
        ctx.rect(-11, -8, 22, 19);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e8304a';
        ctx.fillRect(-11, -8, 22, 6);
        ctx.fillStyle = '#3a1a06';
        for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) ctx.fillRect(-8 + c * 5, 1 + r * 5, 3, 3);
    }
    ctx.restore();
}

/** Two crossed swords `s` across (the Guild War). */
function swordsIcon(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
    emblem(ctx, 4, x, y, s, 0);
}

// ---- skills ----------------------------------------------------------------------------------------------------

/** The guild's skills as the server's catalog has them (the bundled ones until it's said). */
const skillDefsOf = (v: GuildView): GuildSkillDef[] => (v.mine?.skillDefs.length ? v.mine.skillDefs : GUILD_SKILLS);

/** Each skill's picture, `s` across centred on (x, y). */
function skillIcon(ctx: CanvasRenderingContext2D, code: GuildSkillCode, x: number, y: number, s: number): void {
    switch (code) {
        case 'expansion':
            navIcon(ctx, 'MEMBERS', x, y, s * 0.9, '#ffd45c');
            return;
        case 'bloom':
            actionIcon(ctx, 'gift', x, y, s);
            return;
        case 'glory':
            emblem(ctx, 6, x, y, s * 1.05, 0);
            return;
        case 'hoard':
            crestIcon(ctx, x, y, s * 0.95);
            return;
        case 'quests':
            questIcon(ctx, 'wins', x, y, s * 0.85, false);
            return;
        case 'drums':
            swordsIcon(ctx, x, y, s * 1.2);
            return;
        case 'golden':
            emblem(ctx, 0, x, y, s * 1.1, 0);
            return;
    }
}

/** A guild crest, `s` across centred on (x, y): a gold shield with a star (the crests members spend). */
function crestIcon(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 24, s / 24);
    const g = ctx.createLinearGradient(0, -12, 0, 12);
    g.addColorStop(0, '#fff4c0');
    g.addColorStop(0.5, '#f2b53a');
    g.addColorStop(1, '#a8600e');
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.lineTo(10, -10);
    ctx.lineTo(10, 1);
    ctx.quadraticCurveTo(9, 8, 0, 12);
    ctx.quadraticCurveTo(-9, 8, -10, 1);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#3a1a06';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#7a2e9a';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5,
            r = i % 2 ? 2.4 : 5.6;
        ctx.lineTo(Math.cos(a) * r, -1 + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

/** Where each skill's node sits on the skills page, and the strip of numbers over the tree. */
function skillBoxes(L: GuildLayout, defs: GuildSkillDef[]): { strip: Box; nodes: Map<GuildSkillCode, Box> } {
    const m = L.main,
        tall = L.tall;
    const strip = { x: m.x + 30, y: m.y + 26, w: m.w - 60, h: tall ? 96 : 92 };
    const top = strip.y + strip.h + (tall ? 24 : 40),
        bottom = m.y + m.h - 30;
    const nodes = new Map<GuildSkillCode, Box>();
    if (tall) {
        // On a phone one node to a line, in the tree's order (left to right, top to bottom).
        const order = [...defs].sort((a, b) => a.col - b.col || a.row - b.row);
        const pitch = (bottom - top) / order.length,
            h = Math.min(210, pitch - 18);
        order.forEach((s, i) => nodes.set(s.code, { x: m.x + 30, y: top + i * pitch, w: m.w - 60, h }));
    } else {
        // In landscape the tree as it grows: its columns and rows (three and four as shipped), joined by elbowed lines.
        const cols = Math.max(1, ...defs.map(d => d.col + 1)),
            rows = Math.max(1, ...defs.map(d => Math.ceil(d.row + 0.5)));
        const gapX = Math.min(160, m.w * 0.07),
            w = (m.w - 60 - gapX * (cols - 1)) / cols,
            pitch = (bottom - top) / rows,
            h = Math.min(210, pitch - 30);
        for (const s of defs)
            nodes.set(s.code, {
                x: m.x + 30 + s.col * (w + gapX),
                y: top + s.row * pitch + (pitch - h) / 2,
                w,
                h,
            });
    }
    return { strip, nodes };
}

/** The skills page: crests, focus and today's cooperations along the top, then the skill tree (a list on a phone). */
function skillsPage(parts: Part[], L: GuildLayout, v: GuildView): void {
    const g = v.mine!,
        tall = L.tall;
    const defs = skillDefsOf(v);
    const { strip, nodes } = skillBoxes(L, defs);
    const levels = skillLevels(g.skills);
    const focusDef = g.focus ? guildSkill(g.focus, defs) : undefined;
    parts.push({
        draw: ctx => {
            ctx.fillStyle = 'rgba(12,4,28,0.6)';
            roundRect(ctx, strip.x, strip.y, strip.w, strip.h, strip.h / 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(214,170,255,0.45)';
            ctx.lineWidth = 3;
            ctx.stroke();
            const cy = strip.y + strip.h / 2,
                size = strip.h * (tall ? 0.34 : 0.4);
            crestIcon(ctx, strip.x + strip.h * 0.6, cy, strip.h * 0.62);
            text(
                ctx,
                `${g.crests.toLocaleString('en-US')} CRESTS`,
                strip.x + strip.h * 1.1,
                cy + size * 0.36,
                size,
                '#ffe27a',
                'left',
                strip.w * 0.3,
                900,
            );
            text(
                ctx,
                focusDef ? `FOCUS · ${focusDef.name.toUpperCase()}` : 'NO FOCUS YET',
                strip.x + strip.w / 2,
                cy + size * 0.36,
                size,
                focusDef ? '#ffb0d8' : 'rgba(239,230,255,0.7)',
                'center',
                strip.w * 0.36,
                900,
            );
            text(
                ctx,
                `COOPERATION ${g.coopUsed}/${g.coopMax}`,
                strip.x + strip.w - strip.h * 0.5,
                cy + size * 0.36,
                size,
                g.coopUsed >= g.coopMax ? '#ff9db0' : '#c8f55a',
                'right',
                strip.w * 0.3,
                900,
            );
        },
    });
    // The lines between them (landscape): from each skill's right edge to the left edge of what it opens.
    if (!tall)
        parts.push({
            draw: ctx => {
                for (const s of defs)
                    for (const n of s.needs) {
                        const a = nodes.get(n.code),
                            b = nodes.get(s.code);
                        if (!a || !b) continue;
                        const x0 = a.x + a.w,
                            y0 = a.y + a.h / 2,
                            x1 = b.x,
                            y1 = b.y + b.h / 2,
                            xm = (x0 + x1) / 2;
                        const lit = levels[n.code] >= n.level;
                        ctx.strokeStyle = lit ? 'rgba(255,212,92,0.85)' : 'rgba(214,170,255,0.35)';
                        ctx.lineWidth = lit ? 5 : 4;
                        ctx.beginPath();
                        ctx.moveTo(x0, y0);
                        ctx.lineTo(xm, y0);
                        ctx.lineTo(xm, y1);
                        ctx.lineTo(x1, y1);
                        ctx.stroke();
                    }
            },
        });
    for (const s of defs) {
        const b = nodes.get(s.code)!;
        parts.push({
            id: `skill:${s.code}`,
            box: b,
            focus: true,
            draw: (ctx, t, on) =>
                skillNode(ctx, b, s, defs, g.skills, g.focus === s.code, skillOpen(s, levels), on, t, tall),
        });
    }
}

/** A skill's node: its picture in a ring with its level, its name, and a bar to the next level (dim while locked). */
function skillNode(
    ctx: CanvasRenderingContext2D,
    b: Box,
    s: GuildSkillDef,
    defs: GuildSkillDef[],
    states: GuildSkillState[],
    focus: boolean,
    open: boolean,
    on: boolean,
    t: number,
    tall: boolean,
): void {
    const st = states.find(x => x.code === s.code);
    const level = st?.level ?? 0,
        exp = st?.exp ?? 0,
        max = level >= s.max;
    ctx.save();
    if (!open) ctx.globalAlpha = 0.55;
    if (on) {
        ctx.strokeStyle = 'rgba(255,214,255,0.9)';
        ctx.lineWidth = 8;
        roundRect(ctx, b.x - 8, b.y - 8, b.w + 16, b.h + 16, 30);
        ctx.stroke();
    }
    glassPanel(ctx, b.x, b.y, b.w, b.h, 22);
    const trace = () => roundRect(ctx, b.x, b.y, b.w, b.h, 22);
    trace();
    ctx.strokeStyle = focus ? goldGradient(ctx, b.y, b.y + b.h) : 'rgba(214,170,255,0.55)';
    ctx.lineWidth = focus ? 5 : 3;
    ctx.stroke();
    if (focus) shine(ctx, trace, b.x, b.y, b.w, b.h, t, b.y * 0.01, 6);
    // The picture in a ring, its level on a plate under it.
    const r = b.h * 0.36,
        cx = b.x + b.h * 0.5,
        cy = b.y + b.h * 0.46;
    ctx.fillStyle = '#1a0b36';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = goldGradient(ctx, cy - r, cy + r);
    ctx.lineWidth = r * 0.12;
    ctx.stroke();
    skillIcon(ctx, s.code, cx, cy, r * 1.15);
    pill(ctx, { x: cx - r * 0.95, y: cy + r * 0.62, w: r * 1.9, h: r * 0.62 }, `Lv. ${level}`);
    if (!open) drawPadlock(ctx, cx + r * 0.8, cy - r * 0.7, r * 0.55);
    // The name, and the bar to the next level.
    const tx = b.x + b.h * 1.0,
        tw = b.x + b.w - 24 - tx;
    text(ctx, s.name, tx, b.y + b.h * 0.38, b.h * (tall ? 0.24 : 0.2), focus ? '#ffe27a' : '#ffffff', 'left', tw, 900);
    const k = max ? 1 : exp / skillExpFor(s, level);
    progress(
        ctx,
        { x: tx, y: b.y + b.h * 0.52, w: tw, h: b.h * 0.2 },
        k,
        max ? 'MAX' : `${Math.floor(k * 1000) / 10}%`,
    );
    if (!open) {
        // One or two skills it waits on by name; more than that, in a word.
        const need =
            s.needs.length > 2
                ? 'the skills before it'
                : s.needs.map(n => `${guildSkill(n.code, defs)?.name ?? n.code} Lv. ${n.level}`).join(', ');
        text(ctx, `Needs ${need}`, tx, b.y + b.h * 0.9, b.h * 0.14, '#ffb0d8', 'left', tw, 700);
    } else
        text(
            ctx,
            `${s.label}: ${skillValue(s, level)}`,
            tx,
            b.y + b.h * 0.9,
            b.h * 0.14,
            'rgba(239,230,255,0.85)',
            'left',
            tw,
            700,
        );
    ctx.restore();
    // FOCUS on a ribbon over its top right corner.
    if (focus) {
        const rw = Math.min(200, b.w * 0.34),
            rb = { x: b.x + b.w - rw - 20, y: b.y - 22, w: rw, h: 44 };
        const g = ctx.createLinearGradient(0, rb.y, 0, rb.y + rb.h);
        g.addColorStop(0, '#ffe9a0');
        g.addColorStop(1, '#d88a10');
        ctx.fillStyle = g;
        roundRect(ctx, rb.x, rb.y, rb.w, rb.h, 10);
        ctx.fill();
        ctx.strokeStyle = '#3a1a06';
        ctx.lineWidth = 2;
        ctx.stroke();
        text(ctx, 'FOCUS', rb.x + rb.w / 2, rb.y + rb.h * 0.7, rb.h * 0.55, '#2a0f04', 'center', rb.w - 16, 900);
    }
}

/**
 * The window over the skills page for skill `v.skill`: its name (and FOCUS), picture and what it does; its level;
 * what this level and the next give; the EXP to the next and today's cooperations; and Close and Cooperate (or, for
 * the leader and officers while it isn't the focus, Make Focus). Holding Cooperate keeps cooperating.
 */
function skillWindow(parts: Part[], L: GuildLayout, v: GuildView): void {
    const g = v.mine!,
        code = v.skill!,
        defs = skillDefsOf(v),
        s = guildSkill(code, defs)!,
        tall = L.tall,
        m = L.main;
    const levels = skillLevels(g.skills),
        st = g.skills.find(x => x.code === code);
    const level = st?.level ?? 0,
        exp = st?.exp ?? 0,
        max = level >= s.max,
        open = skillOpen(s, levels),
        focus = g.focus === code,
        lead = g.role !== 'member';
    const w = tall ? m.w - 40 : Math.min(1200, m.w - 80),
        h = tall ? Math.min(m.h - 40, 1320) : Math.min(m.h - 40, 1180);
    const b = { x: m.x + (m.w - w) / 2, y: m.y + (m.h - h) / 2, w, h };
    // A shade over the page (a tap on it closes the window), then the window.
    parts.push({
        id: 'skill:close',
        box: { x: -10000, y: -10000, w: 30000, h: 30000 },
        draw: ctx => {
            // Only over the main panel, inside its rounded edge.
            ctx.fillStyle = 'rgba(8,2,20,0.6)';
            roundRect(ctx, m.x, m.y, m.w, m.h, 44);
            ctx.fill();
        },
    });
    const cx = b.x + b.w / 2,
        pad = 50,
        k = tall ? 1 : 0.92;
    parts.push({
        id: 'skill:window',
        box: b,
        draw: (ctx, t) => {
            frame(ctx, b, 30, t, 0.8);
            text(ctx, s.name, cx, b.y + 90 * k, 64 * k, '#ffe27a', 'center', b.w - 300, 900);
            if (focus) {
                const fb = { x: b.x + pad, y: b.y + 40, w: 190, h: 52 };
                pill(ctx, fb, 'FOCUS');
            }
            // The picture.
            const r = 80 * k,
                iy = b.y + 210 * k;
            ctx.fillStyle = '#1a0b36';
            ctx.beginPath();
            ctx.arc(cx, iy, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = goldGradient(ctx, iy - r, iy + r);
            ctx.lineWidth = 8;
            ctx.stroke();
            skillIcon(ctx, code, cx, iy, r * 1.2);
            // What it does, and its level.
            const band = { x: b.x + pad, y: iy + r + 30 * k, w: b.w - 2 * pad, h: 80 * k };
            ctx.fillStyle = 'rgba(12,4,28,0.55)';
            roundRect(ctx, band.x, band.y, band.w, band.h, 18);
            ctx.fill();
            text(ctx, s.description, cx, band.y + band.h * 0.62, band.h * 0.4, '#ffffff', 'center', band.w - 40, 700);
            const lb = { x: b.x + pad + 40, y: band.y + band.h + 30 * k, w: b.w - 2 * pad - 80, h: 52 * k };
            progress(ctx, lb, level / s.max, `Lv. ${level} / ${s.max}`);
            // This level and the next.
            const eff = { x: b.x + pad, y: lb.y + lb.h + 34 * k, w: b.w - 2 * pad, h: 190 * k };
            ctx.fillStyle = 'rgba(12,4,28,0.55)';
            roundRect(ctx, eff.x, eff.y, eff.w, eff.h, 18);
            ctx.fill();
            const r1 = eff.y + eff.h * 0.34,
                r2 = eff.y + eff.h * 0.78,
                fs = 40 * k;
            text(ctx, 'Level Effect', eff.x + 30, r1, fs, '#ffffff', 'left', eff.w * 0.4, 800);
            text(ctx, s.label, eff.x + 30, r2, fs * 0.9, 'rgba(239,230,255,0.85)', 'left', eff.w * 0.36, 700);
            const c1 = eff.x + eff.w * 0.6,
                c2 = eff.x + eff.w - 30;
            text(ctx, `Lv. ${level}`, c1, r1, fs, '#ffffff', 'right', eff.w * 0.2, 800);
            text(ctx, skillValue(s, level), c1, r2, fs, '#ffffff', 'right', eff.w * 0.22, 800);
            if (!max) {
                text(ctx, `Lv. ${level + 1}`, c2, r1, fs, '#ffe27a', 'right', eff.w * 0.2, 900);
                text(ctx, skillValue(s, level + 1), c2, r2, fs, '#ffe27a', 'right', eff.w * 0.22, 900);
                for (const yy of [r1, r2]) {
                    ctx.fillStyle = '#ffc93c';
                    ctx.beginPath();
                    ctx.moveTo(c1 + 40, yy - fs * 0.62);
                    ctx.lineTo(c1 + 70, yy - fs * 0.32);
                    ctx.lineTo(c1 + 40, yy - fs * 0.02);
                    ctx.closePath();
                    ctx.fill();
                }
            } else text(ctx, 'MAX', c2, r1, fs, '#ffe27a', 'right', eff.w * 0.2, 900);
            // The EXP to the next level, today's cooperations, and what one costs.
            const xb = { x: b.x + pad + 40, y: eff.y + eff.h + 40 * k, w: b.w - 2 * pad - 80, h: 52 * k };
            const need = skillExpFor(s, level);
            progress(
                ctx,
                xb,
                max ? 1 : exp / need,
                max ? 'MAX' : `${exp.toLocaleString('en-US')} / ${need.toLocaleString('en-US')} EXP`,
            );
            const ly = xb.y + xb.h + 56 * k;
            let line: string, hint: string;
            if (!open) {
                const names = s.needs.map(n => `${guildSkill(n.code, defs)?.name ?? n.code} Lv. ${n.level}`);
                line = `Opens with ${names.join(' and ')}`;
                hint = 'Cooperate on the skills before it first';
            } else if (max) {
                line = 'This skill is at its highest level';
                hint = 'Choose another focus for the guild';
            } else if (!focus) {
                line = 'Only the guild’s focus can be cooperated on';
                hint = lead ? 'Make it the focus to grow it' : 'Ask your leader or an officer to make it the focus';
            } else {
                line = `Cooperation ${g.coopUsed}/${g.coopMax} today · ${COOP_COST} crests for ${COOP_EXP} EXP`;
                hint = v.touch
                    ? 'Hold the button to cooperate again and again'
                    : 'Hold the button (or press Enter again)';
            }
            text(ctx, line, cx, ly, 38 * k, '#ffffff', 'center', b.w - 2 * pad, 800);
            text(ctx, hint, cx, ly + 50 * k, 32 * k, '#ffd45c', 'center', b.w - 2 * pad, 700);
        },
    });
    // The buttons.
    const bh = 110 * k,
        by = b.y + b.h - bh - 40,
        bw = (b.w - 2 * pad - 40) / 2;
    const close = { x: b.x + pad, y: by, w: bw, h: bh },
        act = { x: b.x + pad + bw + 40, y: by, w: bw, h: bh };
    parts.push({
        id: 'skill:back',
        box: close,
        focus: true,
        draw: (ctx, t, on) => button(ctx, close, 'CLOSE', false, on, t),
    });
    const canCoop = open && focus && !max && g.coopUsed < g.coopMax && g.crests >= COOP_COST;
    if (!focus && lead && open && !max)
        parts.push({
            id: 'skill:focus',
            box: act,
            focus: true,
            draw: (ctx, t, on) => button(ctx, act, 'MAKE FOCUS', true, on, t),
        });
    else
        parts.push({
            id: 'skill:coop',
            box: act,
            focus: true,
            draw: (ctx, t, on) => {
                button(ctx, act, `COOPERATE  ✦${COOP_COST}`, canCoop, on || v.holding, t, !canCoop);
                if (v.holding) {
                    ctx.strokeStyle = 'rgba(255,255,236,0.9)';
                    ctx.lineWidth = 6;
                    roundRect(ctx, act.x - 4, act.y - 4, act.w + 8, act.h + 8, (act.h + 8) / 2);
                    ctx.stroke();
                }
            },
        });
}
