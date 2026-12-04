// The Ranking screen: the leaderboards. The boards down the left (Global; Friends, the player and their friends;
// Guild, the guilds by their members' trophies; Season to come), the top three on a podium, everyone else in a list
// that scrolls, and the player's own place (or their guild's) pinned at its foot.
// Drawn in code in the same look as Profile and the match details: glass panels, gold capsule tabs and gold edges.
// The parts are laid out in design units, five to a view unit (as the landscape mockups' pixels are, near enough).
import * as C from '@/core/config';
import { fairyById } from '@/data/characters';
import type { Layout, RankRow, RankingTab, RankingView } from '@/types';
import { drawFairy } from '@/render/entities/fairy';
import { drawTrophy } from '@/render/icons';
import { ARCADE, FONT, SANS } from '@/render/theme';
import { enter } from '@/render/transition';
import { roundRect } from './emblems';
import { shine } from './kit';
import { tallMenuFit } from './menu-fit';
import type { MenuFit } from './menu-fit';
import { glassPanel } from './roster-screen';
import { capsuleTab } from './profile-screen';
import { drawBanner } from './banner';
import { goldGradient, keyHints, ornateScreen, ornateTitle, pointed } from './ornate';

/** A box, in design or view units. */
export interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}

/** The boards, in the order their tabs run. */
export const RANKING_TABS: RankingTab[] = ['global', 'friends', 'guild', 'season'];

/** The tabs' labels, in the same order. */
const TAB_LABELS = ['GLOBAL', 'FRIENDS', 'GUILD', 'SEASON'];

/** Design units to a view unit. */
export const UNIT = 5;

/** How far apart the list's lines are at least, and how tall each one is (design units); they spread to fill. */
const PITCH = 108,
    LINE_H = 94;

/** Gold, silver and bronze: each place's light, middle and dark tone. */
export const TONES = [
    ['#fff4c0', '#f2b53a', '#a8600e'],
    ['#ffffff', '#c8cfe0', '#6a7290'],
    ['#ffd8b0', '#d08a4a', '#7a3e14'],
];

/**
 * Where the screen's parts sit. The design area is `w` × `h` design units, drawn at (x, y) in the screen's own units
 * (the view's in landscape, the tall menus' on a phone, under `fit`), each design unit 1/UNIT of those.
 */
export interface RankingLayout {
    tall: boolean;
    fit: MenuFit | null;
    x: number;
    y: number;
    w: number;
    h: number;
    /** The tabs' panel (landscape only), the tabs, and the main panel. */
    side: Box | null;
    tabs: Box[];
    main: Box;
    /** The podium's three places: each medal's centre and radius and the plate under it, first, second, third. */
    medals: { x: number; y: number; r: number; plate: Box }[];
    /** The list's heading, its lines, the player's own line, and the scroll bar with its ▲ ▼ buttons. */
    header: Box;
    rows: Box[];
    you: Box;
    bar: Box;
    up: Box;
    down: Box;
}

/**
 * The screen laid out for a view `h` tall (a phone's) or widened by `bleed` (landscape). Without `withTabs` (the
 * Friends screen) the main panel takes the whole room: the full height on a phone, the middle of a landscape screen.
 */
export function rankingLayout(layout: Layout, h: number, bleed: number, withTabs = true): RankingLayout {
    const tall = layout === 'tall';
    const fit = tall ? tallMenuFit(h) : null;
    const x = tall ? 6 : -bleed + 8,
        y = tall ? 40 : 36;
    const w = tall ? (C.TALL_W - 12) * UNIT : (C.VIEW_W + 2 * bleed - 16) * UNIT,
        hh = tall ? (fit!.h - y - 24) * UNIT : (C.VIEW_H - y - 22) * UNIT;
    let side: Box | null = null,
        tabs: Box[],
        main: Box;
    if (!withTabs) {
        tabs = [];
        const mw = tall ? w : Math.min(w, 2300);
        main = { x: (w - mw) / 2, y: 0, w: mw, h: hh };
    } else if (tall) {
        // Two rows of two tabs across the top, the main panel under them.
        const tw = (w - 30) / 2;
        tabs = RANKING_TABS.map((_, i) => ({ x: (i % 2) * (tw + 30), y: Math.floor(i / 2) * 128, w: tw, h: 108 }));
        main = { x: 0, y: 262, w, h: hh - 262 };
    } else {
        // A column of tabs in a panel down the left, the main panel filling the rest.
        const sw = Math.min(500, w * 0.21);
        side = { x: 0, y: 0, w: sw, h: hh };
        tabs = RANKING_TABS.map((_, i) => ({ x: 34, y: 44 + i * 148, w: sw - 68, h: 116 }));
        main = { x: sw + 30, y: 0, w: w - sw - 30, h: hh };
    }
    // The podium: the winner in the middle, a little higher and bigger, second to the left and third to the right.
    const cx = main.x + main.w / 2;
    const spread = tall ? 410 : Math.min(600, main.w * 0.3);
    const r1 = tall ? 100 : 106,
        r2 = tall ? 80 : 86;
    const y1 = main.y + (tall ? 160 : 160),
        y2 = y1 + 26;
    const pw1 = tall ? 380 : 470,
        pw2 = tall ? 330 : 420,
        py = main.y + (tall ? 318 : 322),
        ph = tall ? 112 : 108;
    const medals = [
        { x: cx, y: y1, r: r1, plate: { x: cx - pw1 / 2, y: py, w: pw1, h: ph } },
        { x: cx - spread, y: y2, r: r2, plate: { x: cx - spread - pw2 / 2, y: py + 8, w: pw2, h: ph - 8 } },
        { x: cx + spread, y: y2, r: r2, plate: { x: cx + spread - pw2 / 2, y: py + 8, w: pw2, h: ph - 8 } },
    ];
    // The list: its heading under the podium, as many lines as fit, and the player's own line at the foot.
    const lx = main.x + 34,
        lw = main.w - 68 - 96;
    const header = { x: lx, y: main.y + (tall ? 440 : 444), w: lw, h: 74 };
    const you = { x: main.x + 30, y: main.y + main.h - 150, w: main.w - 60, h: 128 };
    const first = header.y + header.h + 14,
        room = you.y - 22 - first,
        count = Math.max(1, Math.floor(room / PITCH)),
        pitch = room / count;
    const rows = Array.from({ length: count }, (_, i) => ({
        x: lx,
        y: first + i * pitch,
        w: lw,
        h: Math.min(LINE_H * 1.1, pitch * 0.87),
    }));
    // The scroll bar beside the list, between a ▲ and a ▼.
    const bx = lx + lw + 30,
        listTop = header.y,
        listBottom = rows[count - 1].y + rows[count - 1].h;
    const up = { x: bx - 6, y: listTop, w: 62, h: 62 },
        down = { x: bx - 6, y: listBottom - 62, w: 62, h: 62 };
    const bar = { x: bx + 4, y: up.y + up.h + 10, w: 42, h: down.y - 10 - (up.y + up.h + 10) };
    return { tall, fit, x, y, w, h: hh, side, tabs, main, medals, header, rows, you, bar, up, down };
}

/**
 * The tabs, the list's lines, the ▲ ▼ buttons and the scroll bar in view units (their tap targets), for a view `h`
 * tall widened by `bleed`.
 */
export function rankingBoxes(
    layout: Layout,
    h: number = C.TALL_H,
    bleed = 0,
): { tabs: Box[]; rows: Box[]; up: Box; down: Box; bar: Box } {
    const L = rankingLayout(layout, h, bleed);
    /** A design box in view units. */
    const view = (b: Box) => toView(L, b);
    return { tabs: L.tabs.map(view), rows: L.rows.map(view), up: view(L.up), down: view(L.down), bar: view(L.bar) };
}

/** A box in `L`'s design units, in view units (where taps land). */
export function toView(L: RankingLayout, b: Box): Box {
    const s = L.fit ? L.fit.s : 1,
        ox = L.fit ? L.fit.x : 0;
    return {
        x: ox + (L.x + b.x / UNIT) * s,
        y: (L.y + b.y / UNIT) * s,
        w: (b.w / UNIT) * s,
        h: (b.h / UNIT) * s,
    };
}

/** The Ranking screen. */
export class RankingScreen {
    /** Draw on `ctx`. */
    constructor(private ctx: CanvasRenderingContext2D) {}

    /** Draw the screen; `h` is the view's height on a phone, `bleed` how far a widened landscape view reaches. */
    draw(v: RankingView, t: number, layout: Layout = 'wide', h: number = C.TALL_H, bleed = 0): void {
        const ctx = this.ctx;
        const L = rankingLayout(layout, h, bleed);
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
        enter(ctx, 'bg', () => ornateScreen(ctx, t, W, H, bleed, '', L.tall));
        enter(ctx, 'bar', () => ornateTitle(ctx, 'RANKING', W, t, L.tall));
        /** Runs `draw` in design units. */
        const design = (draw: () => void) => {
            ctx.save();
            ctx.translate(L.x, L.y);
            ctx.scale(1 / UNIT, 1 / UNIT);
            draw();
            ctx.restore();
        };
        if (L.side) {
            const side = L.side;
            enter(
                ctx,
                'panels',
                () =>
                    design(() => {
                        rankFrame(ctx, side, 40, t, 0.4);
                        this.summary(v, side, L.tabs[L.tabs.length - 1], t);
                    }),
                { dx: -22 },
            );
        }
        L.tabs.forEach((b, i) =>
            enter(ctx, 'buttons', () => design(() => this.tab(b, i, RANKING_TABS[i] === v.tab, t)), { i }),
        );
        enter(ctx, 'panels', () =>
            design(() => {
                rankFrame(ctx, L.main, 44, t, 1.1);
                if (v.message) this.message(v.message, L);
                else {
                    this.podium(v, L, t);
                    this.heading(L.header, v.unit);
                    this.list(v, L, t);
                }
                this.you(v.me, L.you, t);
            }),
        );
        enter(ctx, 'hint', () =>
            keyHints(
                ctx,
                [
                    [['◀', '▶'], 'BOARDS'],
                    [['▲', '▼'], 'SCROLL'],
                    [['ESC'], 'BACK'],
                ],
                W / 2,
                v.touch
                    ? [
                          [['TAP'], 'A BOARD'],
                          [['SWIPE'], 'SCROLL'],
                          [['BACK'], 'RETURN'],
                      ]
                    : null,
            ),
        );
        ctx.restore();
    }

    /**
     * Under the tabs, how the board stands: a laurelled cup, how many players are ranked, and the top share of them
     * the player is in.
     */
    private summary(v: RankingView, side: Box, last: Box, t: number): void {
        if (!v.players) return;
        const ctx = this.ctx;
        const cx = side.x + side.w / 2,
            top = last.y + last.h + 60,
            room = side.y + side.h - 40 - top;
        if (room < 380) return;
        const cy = top + room * 0.32;
        wreath(ctx, cx, cy, 92, TONES[0], t);
        drawTrophy(ctx, cx, cy + 6, 120);
        ctx.textAlign = 'center';
        ctx.font = `${60}px ${ARCADE}`;
        ctx.fillStyle = '#ffe27a';
        ctx.fillText(v.players.toLocaleString('en-US'), cx, cy + 170, side.w - 60);
        ctx.font = `800 ${34}px ${SANS}`;
        ctx.fillStyle = 'rgba(239,230,255,0.9)';
        ctx.fillText(v.unit === 'guild' ? 'GUILDS RANKED' : 'PLAYERS RANKED', cx, cy + 222, side.w - 60);
        if (!v.me.rank) return;
        const share = Math.max(1, Math.ceil((v.me.rank / v.players) * 100));
        const pw = side.w - 120,
            py = cy + 262,
            ph = 70;
        ctx.fillStyle = '#12082a';
        roundRect(ctx, cx - pw / 2, py, pw, ph, ph / 2);
        ctx.fill();
        ctx.strokeStyle = goldGradient(ctx, py, py + ph);
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.font = `800 ${32}px ${SANS}`;
        ctx.fillStyle = '#ffe27a';
        ctx.fillText(`YOU: TOP ${share}%`, cx, py + ph * 0.64, pw - 30);
    }

    /** A board's tab: Profile's capsule, gold for the board showing, with its icon and name. */
    private tab(b: Box, i: number, on: boolean, t: number): void {
        const ctx = this.ctx;
        capsuleTab(ctx, b.x, b.y, b.w, b.h, on, t);
        const size = b.h * 0.42,
            icon = b.h * 0.5,
            gap = b.h * 0.18;
        ctx.font = `900 ${size}px ${SANS}`;
        const label = TAB_LABELS[i];
        const tw = Math.min(ctx.measureText(label).width, b.w - icon - gap - b.h * 0.8),
            x0 = b.x + (b.w - icon - gap - tw) / 2,
            cy = b.y + b.h / 2;
        const ink = on ? '#2a0f04' : '#ffffff';
        tabIcon(ctx, i, x0 + icon / 2, cy, icon, ink);
        ctx.textAlign = 'left';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 8;
        ctx.strokeStyle = on ? 'rgba(255,248,214,0.85)' : 'rgba(20,6,40,0.9)';
        ctx.strokeText(label, x0 + icon + gap, cy + size * 0.36, tw);
        ctx.fillStyle = ink;
        ctx.fillText(label, x0 + icon + gap, cy + size * 0.36, tw);
    }

    /** The top three: a medal each (the winner's crowned, in a burst of light), its laurels, ribbon and plate. */
    private podium(v: RankingView, L: RankingLayout, t: number): void {
        const ctx = this.ctx;
        const m0 = L.medals[0];
        // The winner's light: soft rays turning slowly behind her medal.
        ctx.save();
        ctx.translate(m0.x, m0.y);
        const glow = ctx.createRadialGradient(0, 0, m0.r * 0.6, 0, 0, m0.r * 2.6);
        glow.addColorStop(0, 'rgba(255,214,120,0.55)');
        glow.addColorStop(1, 'rgba(255,214,120,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, m0.r * 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.rotate(t * 0.12);
        ctx.fillStyle = 'rgba(255,226,150,0.12)';
        for (let i = 0; i < 12; i++) {
            ctx.rotate((Math.PI * 2) / 12);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(m0.r * 2.5, -m0.r * 0.22);
            ctx.lineTo(m0.r * 2.5, m0.r * 0.22);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
        // Second and third first, so the winner's laurels lie over theirs if they ever meet.
        for (const i of [1, 2, 0]) {
            const m = L.medals[i],
                row = v.podium[i] ?? null;
            this.plate(row, m.plate, i, t);
            wreath(ctx, m.x, m.y, m.r * 1.22, TONES[i], t);
            medal(ctx, row, m.x, m.y, m.r, TONES[i], t);
            if (i === 0) crown(ctx, m.x, m.y - m.r * 1.08, m.r * 0.62, t);
            ribbon(ctx, i, m.x, m.y + m.r * 0.98, m.r * 1.3, m.r * 0.5);
        }
    }

    /** A podium place's plate: the name and the trophies, edged in its place's tone (an empty place says so). */
    private plate(row: RankRow | null, b: Box, i: number, t: number): void {
        const ctx = this.ctx;
        glassPanel(ctx, b.x, b.y, b.w, b.h, 26);
        const trace = () => roundRect(ctx, b.x, b.y, b.w, b.h, 26);
        trace();
        const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
        g.addColorStop(0, TONES[i][0]);
        g.addColorStop(0.5, TONES[i][1]);
        g.addColorStop(1, TONES[i][2]);
        ctx.strokeStyle = g;
        ctx.lineWidth = 5;
        ctx.stroke();
        shine(ctx, trace, b.x, b.y, b.w, b.h, t, 2 + i, 7);
        const cx = b.x + b.w / 2,
            k = b.h / 116;
        ctx.textAlign = 'center';
        ctx.font = `800 ${46 * k}px ${SANS}`;
        ctx.fillStyle = row ? '#ffffff' : 'rgba(224,214,255,0.6)';
        ctx.fillText(row ? (row.tag ? `[${row.tag}] ${row.name}` : row.name) : '—', cx, b.y + 52 * k, b.w - 40);
        if (!row) return;
        trophies(ctx, row.trophies, cx, b.y + 82 * k, 40 * k, 'center');
    }

    /** The list's heading: #, PLAYER and TROPHIES on a slim dark band. */
    private heading(b: Box, unit: RankingView['unit']): void {
        const ctx = this.ctx;
        ctx.fillStyle = 'rgba(18,8,42,0.85)';
        roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
        ctx.fill();
        ctx.strokeStyle = goldGradient(ctx, b.y, b.y + b.h);
        ctx.lineWidth = 3;
        ctx.stroke();
        const c = columns(b);
        ctx.font = `800 ${b.h * 0.46}px ${SANS}`;
        ctx.fillStyle = '#ffe27a';
        ctx.textAlign = 'center';
        ctx.fillText('#', c.rank, b.y + b.h * 0.66);
        ctx.textAlign = 'left';
        ctx.fillText(unit === 'guild' ? 'GUILD' : 'PLAYER', c.name, b.y + b.h * 0.66);
        drawTrophy(ctx, c.trophy, b.y + b.h / 2, b.h * 0.62);
        ctx.fillText('TROPHIES', c.count, b.y + b.h * 0.66);
    }

    /** The list below the podium: the lines in view, the player's own lit up, and the scroll bar beside them. */
    private list(v: RankingView, L: RankingLayout, t: number): void {
        const ctx = this.ctx;
        const shown = v.list.slice(v.start, v.start + L.rows.length);
        shown.forEach((row, k) => {
            const b = L.rows[k];
            // Every other line a shade lighter; the player's ringed in pink light.
            if (row.me) {
                ctx.save();
                ctx.strokeStyle = 'rgba(255,150,255,0.35)';
                ctx.lineWidth = 18 + 5 * Math.sin(t * 5);
                roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
                ctx.stroke();
                ctx.restore();
            }
            ctx.fillStyle = (v.start + k) % 2 ? 'rgba(130,70,230,0.28)' : 'rgba(40,16,86,0.55)';
            roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
            ctx.fill();
            if (row.me) {
                ctx.strokeStyle = 'rgba(255,214,255,0.95)';
                ctx.lineWidth = 4;
                ctx.stroke();
            }
            this.line(row, b, t);
        });
        if (!v.list.length) return;
        // The scroll bar, between its ▲ and ▼ (dim at either end).
        const n = L.rows.length,
            max = Math.max(0, v.list.length - n);
        arrowButton(ctx, L.up, -1, v.start > 0);
        arrowButton(ctx, L.down, 1, v.start < max);
        const b = L.bar;
        ctx.fillStyle = 'rgba(20,10,44,0.8)';
        roundRect(ctx, b.x, b.y, b.w, b.h, b.w / 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(214,170,255,0.6)';
        ctx.lineWidth = 3;
        ctx.stroke();
        const th = max ? Math.max(70, (b.h * n) / v.list.length) : b.h - 12;
        const g = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0);
        g.addColorStop(0, '#ffe9a0');
        g.addColorStop(1, '#e09a2c');
        ctx.fillStyle = g;
        roundRect(ctx, b.x + 7, b.y + 6 + (max ? ((b.h - 12 - th) * v.start) / max : 0), b.w - 14, th, (b.w - 14) / 2);
        ctx.fill();
    }

    /** One line's content over `b`: the place on a dark pill, the avatar in a gold ring, the name and the trophies. */
    private line(row: RankRow, b: Box, t: number, you = false): void {
        const ctx = this.ctx;
        const c = columns(b),
            k = b.h / LINE_H;
        // The place.
        const pw = (you ? 190 : 150) * Math.min(1, k),
            ph = b.h * 0.7;
        ctx.fillStyle = '#12082a';
        roundRect(ctx, c.rank - pw / 2, b.y + (b.h - ph) / 2, pw, ph, ph / 2);
        ctx.fill();
        ctx.strokeStyle = you ? goldGradient(ctx, b.y, b.y + b.h) : 'rgba(214,170,255,0.7)';
        ctx.lineWidth = you ? 4 : 3;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.font = `${ph * 0.52}px ${ARCADE}`;
        ctx.fillStyle = you ? '#ffe27a' : '#ffffff';
        ctx.fillText(
            row.rank ? (you ? `#${row.rank}` : String(row.rank)) : '#—',
            c.rank,
            b.y + b.h / 2 + ph * 0.2,
            pw - 16,
        );
        // The avatar, the name and the trophies.
        const r = b.h * 0.42;
        medal(ctx, row, c.avatar, b.y + b.h / 2, r, TONES[0], t, true);
        ctx.textAlign = 'left';
        ctx.font = `800 ${b.h * (you ? 0.4 : 0.42)}px ${SANS}`;
        ctx.fillStyle = '#ffffff';
        // A guild's line names it after its tag; the pinned line is YOU (or YOUR GUILD) with the name after it.
        const name = row.tag ? `[${row.tag}] ${row.name}` : row.name,
            mine = row.banner ? 'YOUR GUILD' : 'YOU';
        ctx.fillText(you ? mine : name, c.name, b.y + b.h * 0.64, c.trophy - c.name - 60);
        if (!you && row.members !== undefined) {
            const nw = Math.min(ctx.measureText(name).width, c.trophy - c.name - 60);
            ctx.font = `700 ${b.h * 0.28}px ${SANS}`;
            ctx.fillStyle = 'rgba(224,214,255,0.75)';
            ctx.fillText(`${row.members} MEMBERS`, c.name + nw + 22, b.y + b.h * 0.62, c.trophy - c.name - nw - 90);
        }
        if (you && row.name) {
            const yw = ctx.measureText(mine).width;
            ctx.font = `700 ${b.h * 0.3}px ${SANS}`;
            ctx.fillStyle = 'rgba(224,214,255,0.85)';
            ctx.fillText(name, c.name + yw + 24, b.y + b.h * 0.62, c.trophy - c.name - yw - 90);
        }
        trophies(ctx, row.trophies, c.trophy, b.y + b.h / 2, b.h * 0.5, 'left');
    }

    /** The player's own line at the foot: a glowing gold-edged capsule. */
    private you(me: RankRow, b: Box, t: number): void {
        const ctx = this.ctx;
        ctx.save();
        ctx.shadowColor = 'rgba(255,170,80,0.6)';
        ctx.shadowBlur = 26 + 6 * Math.sin(t * 2.4);
        const fill = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
        fill.addColorStop(0, '#3a1a6e');
        fill.addColorStop(0.5, '#220e48');
        fill.addColorStop(1, '#2e145a');
        ctx.fillStyle = fill;
        roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
        ctx.fill();
        ctx.restore();
        const trace = () => roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
        trace();
        ctx.strokeStyle = goldGradient(ctx, b.y, b.y + b.h);
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,180,255,0.5)';
        ctx.lineWidth = 3;
        roundRect(ctx, b.x + 9, b.y + 9, b.w - 18, b.h - 18, (b.h - 18) / 2);
        ctx.stroke();
        shine(ctx, trace, b.x, b.y, b.w, b.h, t, 4.2, 6);
        this.line(me, { x: b.x + 4, y: b.y + 8, w: b.w - 8, h: b.h - 16 }, t, true);
    }

    /** A line or two in the list's place (loading, empty, or a board still to come), under a faint emblem. */
    private message(text: string, L: RankingLayout): void {
        const ctx = this.ctx;
        const cx = L.main.x + L.main.w / 2,
            cy = L.main.y + (L.you.y - L.main.y) / 2;
        ctx.save();
        ctx.globalAlpha = 0.35;
        drawTrophy(ctx, cx, cy - 150, 150);
        ctx.restore();
        ctx.textAlign = 'center';
        text.split('\n').forEach((l, i) => {
            ctx.font = i ? `italic 600 ${L.tall ? 40 : 44}px ${FONT}` : `800 ${L.tall ? 50 : 56}px ${SANS}`;
            ctx.fillStyle = i ? 'rgba(239,230,255,0.9)' : '#ffe27a';
            ctx.fillText(l, cx, cy + 20 + i * 70, L.main.w - 80);
        });
    }
}

/** A glass panel with a gold edge over `b`, rounded `r`, its edge catching the light now and then (design units). */
export function rankFrame(ctx: CanvasRenderingContext2D, b: Box, r: number, t: number, phase: number): void {
    glassPanel(ctx, b.x, b.y, b.w, b.h, r);
    const trace = () => roundRect(ctx, b.x - 6, b.y - 6, b.w + 12, b.h + 12, r + 6);
    trace();
    ctx.strokeStyle = goldGradient(ctx, b.y, b.y + b.h);
    ctx.lineWidth = 5;
    ctx.stroke();
    shine(ctx, trace, b.x - 6, b.y - 6, b.w + 12, b.h + 12, t, phase, 8);
}

/** Where a line's columns fall across `b`: the place's centre, the avatar's centre, the name, the cup and its count. */
function columns(b: Box): { rank: number; avatar: number; name: number; trophy: number; count: number } {
    const narrow = b.w < 1500;
    const rank = b.x + (narrow ? 90 : 110),
        avatar = rank + (narrow ? 135 : 170),
        name = avatar + (narrow ? 70 : 90),
        trophy = b.x + b.w - (narrow ? 300 : 380);
    return { rank, avatar, name, trophy, count: trophy + 50 };
}

/** A gold cup and a count of trophies, `size` tall, centred on `y`, starting at `x` or centred on it. */
export function trophies(
    ctx: CanvasRenderingContext2D,
    n: number,
    x: number,
    y: number,
    size: number,
    align: 'left' | 'center',
): void {
    const text = n.toLocaleString('en-US');
    ctx.font = `800 ${size}px ${SANS}`;
    const tw = ctx.measureText(text).width,
        cup = size * 1.1,
        gap = size * 0.25;
    const x0 = align === 'center' ? x - (cup + gap + tw) / 2 : x;
    drawTrophy(ctx, x0 + cup / 2, y, cup);
    ctx.textAlign = 'left';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.14;
    ctx.strokeStyle = 'rgba(20,6,40,0.9)';
    ctx.strokeText(text, x0 + cup + gap, y + size * 0.36);
    ctx.fillStyle = '#ffe9a0';
    ctx.fillText(text, x0 + cup + gap, y + size * 0.36);
}

/**
 * A player's face in a round medal `r` across centred on (x, y): their avatar's portrait (or her in-game look until
 * it has loaded), ringed in a place's tone; a thinner plain gold ring for the list (`small`). An empty place shows a
 * question mark.
 */
export function medal(
    ctx: CanvasRenderingContext2D,
    row: RankRow | null,
    x: number,
    y: number,
    r: number,
    tone: string[],
    t: number,
    small = false,
): void {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    const bg = ctx.createRadialGradient(x, y - r * 0.3, r * 0.1, x, y, r);
    bg.addColorStop(0, '#5a2fa0');
    bg.addColorStop(1, '#1c0b3c');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.clip();
    if (row?.banner) {
        // A guild: its banner standing on its own colour.
        ctx.fillStyle = 'rgba(18,8,42,0.9)';
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        drawBanner(ctx, row.banner, x - r * 0.72, y - r * 0.86, r * 1.44, r * 1.72, t);
    } else if (row) {
        const fy = fairyById(row.avatar);
        const p = fy.portrait;
        if (p && p.img.complete && p.img.naturalWidth) {
            const [fx, fyy, fr] = p.face;
            ctx.drawImage(p.img, fx - fr, fyy - fr, fr * 2, fr * 2, x - r, y - r, r * 2, r * 2);
        } else drawFairy(ctx, fy, x, y + r * 0.09, 2.4 * (r / 44), t);
    } else {
        ctx.textAlign = 'center';
        ctx.font = `${r * 0.9}px ${ARCADE}`;
        ctx.fillStyle = 'rgba(224,214,255,0.5)';
        ctx.fillText('?', x, y + r * 0.32);
    }
    ctx.restore();
    const ring = ctx.createLinearGradient(0, y - r, 0, y + r);
    ring.addColorStop(0, tone[0]);
    ring.addColorStop(0.5, tone[1]);
    ring.addColorStop(1, tone[2]);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#1a0a10';
    ctx.lineWidth = small ? r * 0.2 : r * 0.2;
    ctx.stroke();
    ctx.strokeStyle = ring;
    ctx.lineWidth = small ? r * 0.1 : r * 0.13;
    ctx.stroke();
}

/** A laurel wreath round the lower part of a circle `r` across centred on (x, y), its leaves in a place's tone. */
function wreath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, tone: string[], t: number): void {
    ctx.save();
    ctx.translate(x, y);
    const g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, tone[0]);
    g.addColorStop(0.5, tone[1]);
    g.addColorStop(1, tone[2]);
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(26,10,16,0.85)';
    ctx.lineWidth = r * 0.025;
    const leaves = 8;
    for (const dir of [-1, 1]) {
        for (let i = 0; i < leaves; i++) {
            // From the foot of the medal up its side, the leaves getting smaller toward the top.
            const a = Math.PI / 2 + dir * (0.35 + (i / (leaves - 1)) * 1.75);
            const size = r * (0.24 - i * 0.012) * (1 + 0.04 * Math.sin(t * 2 + i));
            ctx.save();
            ctx.translate(Math.cos(a) * r, Math.sin(a) * r);
            ctx.rotate(a + (dir * Math.PI) / 2 + dir * 0.5);
            ctx.beginPath();
            ctx.ellipse(0, 0, size, size * 0.42, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }
    }
    ctx.restore();
}

/** The winner's crown, `w` wide, its foot centred on (x, y), with three gems and a glint. */
function crown(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, t: number): void {
    const h = w * 0.62;
    ctx.save();
    ctx.translate(x, y);
    const g = ctx.createLinearGradient(0, -h, 0, 0);
    g.addColorStop(0, '#fff4c0');
    g.addColorStop(0.5, '#f2b53a');
    g.addColorStop(1, '#a8600e');
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0);
    ctx.lineTo(-w / 2 - w * 0.04, -h * 0.85);
    ctx.lineTo(-w * 0.22, -h * 0.42);
    ctx.lineTo(0, -h);
    ctx.lineTo(w * 0.22, -h * 0.42);
    ctx.lineTo(w / 2 + w * 0.04, -h * 0.85);
    ctx.lineTo(w / 2, 0);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#2a1006';
    ctx.lineWidth = w * 0.07;
    ctx.stroke();
    ctx.fillStyle = g;
    ctx.fill();
    for (const [gx, col] of [
        [-w * 0.3, '#ff6fa8'],
        [0, '#8fd8ff'],
        [w * 0.3, '#ff6fa8'],
    ] as const) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(gx, -h * 0.2, w * 0.06, 0, Math.PI * 2);
        ctx.fill();
    }
    // A glint across it every few seconds.
    const at = (t % 4) / 0.8;
    if (at < 1) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(255,255,230,${0.7 * Math.sin(at * Math.PI)})`;
        ctx.beginPath();
        ctx.arc(-w / 2 + w * at, -h * 0.5, w * 0.12, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

/** A ribbon across the foot of a medal, `w` wide and `h` tall, centred on (x, y), with the place's number. */
function ribbon(ctx: CanvasRenderingContext2D, i: number, x: number, y: number, w: number, h: number): void {
    const fills = [
        ['#e8304a', '#9a1028'],
        ['#7a8ad8', '#3a4a90'],
        ['#e07a3a', '#8a3e10'],
    ][i];
    ctx.save();
    const g = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    g.addColorStop(0, fills[0]);
    g.addColorStop(1, fills[1]);
    pointed(ctx, x - w / 2, y - h / 2, w, h, h * 0.45);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = goldGradient(ctx, y - h / 2, y + h / 2);
    ctx.lineWidth = h * 0.09;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `${h * 0.72}px ${ARCADE}`;
    ctx.lineWidth = h * 0.12;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(40,6,14,0.9)';
    ctx.strokeText(String(i + 1), x, y + h * 0.26);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(i + 1), x, y + h * 0.26);
    ctx.restore();
}

/** A round ▲ (`dir` −1) or ▼ (1) button over `b`, dim when there's nowhere further to go. */
export function arrowButton(ctx: CanvasRenderingContext2D, b: Box, dir: number, live: boolean): void {
    const cx = b.x + b.w / 2,
        cy = b.y + b.h / 2,
        r = b.w / 2;
    ctx.save();
    ctx.globalAlpha = live ? 1 : 0.4;
    ctx.fillStyle = '#1a0b36';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = goldGradient(ctx, cy - r, cy + r);
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.42, cy - dir * r * 0.18);
    ctx.lineTo(cx, cy + dir * r * 0.28);
    ctx.lineTo(cx + r * 0.42, cy - dir * r * 0.18);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffe27a';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.restore();
}

/**
 * A board's icon `s` across centred on (x, y) in `ink`: a crown (Global), two people (Friends), a shield (Guild) or
 * a laurel ring (Season).
 */
export function tabIcon(ctx: CanvasRenderingContext2D, i: number, x: number, y: number, s: number, ink: string): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 20, s / 20);
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (i === 0) {
        ctx.beginPath();
        ctx.moveTo(-9, 6);
        ctx.lineTo(-10, -5);
        ctx.lineTo(-4.5, -0.5);
        ctx.lineTo(0, -8);
        ctx.lineTo(4.5, -0.5);
        ctx.lineTo(10, -5);
        ctx.lineTo(9, 6);
        ctx.closePath();
        ctx.fill();
    } else if (i === 1) {
        for (const [px, k] of [
            [-4, 0.85],
            [4, 1],
        ] as const) {
            ctx.globalAlpha = k === 1 ? 1 : 0.75;
            ctx.beginPath();
            ctx.arc(px, -4, 3.6 * k, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(px, 6, 6.5 * k, 5 * k, 0, Math.PI, 0);
            ctx.fill();
        }
    } else if (i === 2) {
        // A shield's outline with a diamond inside.
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -9);
        ctx.lineTo(8, -6);
        ctx.quadraticCurveTo(8, 5, 0, 10);
        ctx.quadraticCurveTo(-8, 5, -8, -6);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -4.5);
        ctx.lineTo(3.8, 0);
        ctx.lineTo(0, 5);
        ctx.lineTo(-3.8, 0);
        ctx.closePath();
        ctx.fill();
    } else {
        // A laurel wreath: two sprigs of leaves curving up from the foot, a small star between their tips.
        for (const dir of [-1, 1]) {
            for (let k = 0; k < 5; k++) {
                const a = Math.PI / 2 + dir * (0.45 + k * 0.5);
                ctx.save();
                ctx.translate(Math.cos(a) * 7.5, Math.sin(a) * 7.5);
                ctx.rotate(a + (dir * Math.PI) / 2 + dir * 0.45);
                ctx.beginPath();
                ctx.ellipse(0, 0, 3.4 - k * 0.25, 1.6, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4 - Math.PI / 2,
                rr = k % 2 ? 1.1 : 3;
            ctx.lineTo(Math.cos(a) * rr, -2 + Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();
}
