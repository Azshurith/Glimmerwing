// The Friends screen: four pages, the friend list (with a search box and a sort button, and a chat, gift and ⋯
// button on each line), adding a friend by name or ID (and the requests sent), the requests waiting for an answer,
// and who's blocked. Drawn in one big panel, laid out by the Ranking screen's layout without its board tabs (in its
// design units), in the same look: capsule tabs, glass lines, gold-ringed avatars and round gold buttons.
// The search and add boxes are drawn here, but typed into through the page's own input laid over them (main.ts).
import { SANS } from '@/render/theme';
import { enter } from '@/render/transition';
import type { FriendLine, FriendsPage, FriendsView, Layout } from '@/types';
import { roundRect } from './emblems';
import { goldGradient, keyHints, ornateScreen, ornateTitle } from './ornate';
import { capsuleTab } from './profile-screen';
import { arrowButton, medal, rankFrame, rankingLayout, TONES, toView, UNIT } from './ranking-screen';
import type { Box, RankingLayout } from './ranking-screen';
import { glassPanel } from './roster-screen';
import { shine } from './kit';
import * as C from '@/core/config';

/** The pages, in the order their tabs run. */
export const FRIENDS_PAGES: FriendsPage[] = ['list', 'add', 'requests', 'blocked'];

/** What the buttons on a line of each page do, in order from the left. */
export const LINE_BUTTONS: Record<FriendsPage, string[]> = {
    list: ['chat', 'gift', 'more'],
    add: ['cancel'],
    requests: ['accept', 'decline'],
    blocked: ['unblock'],
};

/** Where the Friends board's parts sit in the main panel, in design units. */
interface FriendsLayout {
    tabs: Box[];
    /** The list page's search box and sort button; the add page's box and its send button (else null). */
    field: Box | null;
    side: Box | null;
    /** A line of words above the lines (the add page's, or how many requests or blocks there are). */
    caption: Box;
    /** The lines in view, and each one's buttons. */
    lines: Box[];
    buttons: Box[][];
    /** The scroll bar and its ▲ ▼ buttons, and the strip along the foot (the player's code, stardust, news). */
    up: Box;
    down: Box;
    bar: Box;
    foot: Box;
}

/** The Friends board laid out in the main panel of `L`, for page `page`. */
function friendsLayout(L: RankingLayout, page: FriendsPage): FriendsLayout {
    const m = L.main,
        pad = 30,
        tall = L.tall;
    // The page tabs: one row in landscape, two by two upright.
    let tabs: Box[];
    let top: number;
    if (tall) {
        const tw = (m.w - 2 * pad - 16) / 2;
        tabs = FRIENDS_PAGES.map((_, i) => ({
            x: m.x + pad + (i % 2) * (tw + 16),
            y: m.y + 26 + Math.floor(i / 2) * 118,
            w: tw,
            h: 102,
        }));
        top = m.y + 26 + 236 + 20;
    } else {
        // Four tabs of one width side by side.
        const gap = 18,
            tw = (m.w - 2 * pad - gap * 3) / 4;
        tabs = FRIENDS_PAGES.map((_, i) => ({ x: m.x + pad + i * (tw + gap), y: m.y + 28, w: tw, h: 96 }));
        top = m.y + 28 + 96 + 26;
    }
    const inner = { x: m.x + pad, w: m.w - 2 * pad };
    let field: Box | null = null,
        side: Box | null = null;
    let caption: Box;
    let listTop: number;
    if (page === 'list') {
        // The search box, and the sort button beside it.
        const sw = tall ? 300 : 460;
        field = { x: inner.x, y: top, w: inner.w - sw - 24, h: 82 };
        side = { x: inner.x + inner.w - sw, y: top, w: sw, h: 82 };
        caption = { x: inner.x, y: top, w: 0, h: 0 };
        listTop = top + 82 + 22;
    } else if (page === 'add') {
        // A heading and a line of help, the box to type a name or ID with SEND beside it, then the requests sent.
        caption = { x: inner.x, y: top, w: inner.w, h: 130 };
        const bw = tall ? 220 : 260;
        field = { x: inner.x, y: top + 140, w: inner.w - bw - 24, h: 90 };
        side = { x: inner.x + inner.w - bw, y: top + 140, w: bw, h: 90 };
        listTop = top + 140 + 90 + 110;
    } else {
        caption = { x: inner.x, y: top, w: inner.w, h: 60 };
        listTop = top + 76;
    }
    // The strip along the foot, then the lines filling the room above it.
    const foot = { x: inner.x, y: m.y + m.h - 26 - 70, w: inner.w, h: 70 };
    const pitch0 = tall ? 158 : 112,
        room = foot.y - 16 - listTop,
        count = Math.max(1, Math.floor(room / pitch0)),
        pitch = room / count,
        lh = Math.min(tall ? 144 : 102, pitch * 0.88);
    const lw = inner.w - 84;
    const lines = Array.from({ length: count }, (_, i) => ({ x: inner.x, y: listTop + i * pitch, w: lw, h: lh }));
    // Each line's buttons, against its right end.
    const kinds = LINE_BUTTONS[page];
    const buttons = lines.map(b => {
        const h = b.h * 0.66,
            y = b.y + (b.h - h) / 2;
        const widths = kinds.map(k =>
            k === 'chat' || k === 'gift' || k === 'more'
                ? tall
                    ? 96
                    : 100
                : tall
                  ? 170
                  : k === 'accept' || k === 'unblock'
                    ? 230
                    : 200,
        );
        let x = b.x + b.w - 24;
        const out: Box[] = [];
        for (let i = widths.length - 1; i >= 0; i--) {
            x -= widths[i];
            out[i] = { x, y, w: widths[i], h };
            x -= 16;
        }
        return out;
    });
    const bx = inner.x + inner.w - 54,
        last = lines[lines.length - 1];
    const up = { x: bx, y: listTop, w: 58, h: 58 },
        down = { x: bx, y: last.y + last.h - 58, w: 58, h: 58 };
    const bar = { x: bx + 9, y: up.y + up.h + 10, w: 40, h: down.y - 10 - (up.y + up.h + 10) };
    return { tabs, field, side, caption, lines, buttons, up, down, bar, foot };
}

/** Where the ⋯ menu's items sit, for the line `line` in view (its slot) with `n` items, in design units. */
function menuItems(L: RankingLayout, F: FriendsLayout, slot: number, n: number): Box[] {
    const anchor = F.buttons[slot]?.[F.buttons[slot].length - 1] ?? F.lines[slot];
    const w = L.tall ? 440 : 400,
        ih = L.tall ? 92 : 80;
    const below = anchor.y + anchor.h + 10;
    const y0 = below + n * ih > L.main.y + L.main.h - 20 ? anchor.y - 10 - n * ih : below;
    const x = Math.min(anchor.x + anchor.w - w, L.main.x + L.main.w - 30 - w);
    return Array.from({ length: n }, (_, i) => ({ x, y: y0 + i * ih, w, h: ih }));
}

/**
 * The Friends board's tap targets in view units, for a view `h` tall widened by `bleed`: the page tabs, the box and
 * the button beside it, the lines in view and their buttons, the scroll bar and its buttons, and the ⋯ menu's items
 * (for the line `menu.slot` in view, with `menu.n` items) when it's open.
 */
export function friendsBoxes(
    layout: Layout,
    h: number,
    bleed: number,
    page: FriendsPage,
    menu: { slot: number; n: number } | null,
): {
    tabs: Box[];
    field: Box | null;
    side: Box | null;
    lines: Box[];
    buttons: Box[][];
    up: Box;
    down: Box;
    bar: Box;
    menu: Box[];
} {
    const L = rankingLayout(layout, h, bleed, false),
        F = friendsLayout(L, page);
    const v = (b: Box) => toView(L, b);
    return {
        tabs: F.tabs.map(v),
        field: F.field && v(F.field),
        side: F.side && v(F.side),
        lines: F.lines.map(v),
        buttons: F.buttons.map(row => row.map(v)),
        up: v(F.up),
        down: v(F.down),
        bar: v(F.bar),
        menu: menu ? menuItems(L, F, menu.slot, menu.n).map(v) : [],
    };
}

/** How many lines of a page are in view at once in this layout. */
export function friendsShown(layout: Layout, h: number = C.TALL_H, bleed = 0, page: FriendsPage = 'list'): number {
    return friendsLayout(rankingLayout(layout, h, bleed, false), page).lines.length;
}

/** The Friends screen: the night, the heading, the board in its framed panel and the key hints. */
export class FriendsScreen {
    /** Draw on `ctx`. */
    constructor(private ctx: CanvasRenderingContext2D) {}

    /** Draw the board `v`; `h` is the view's height on a phone, `bleed` how far a widened landscape view reaches. */
    draw(v: FriendsView, touch: boolean, t: number, layout: Layout = 'wide', h: number = C.TALL_H, bleed = 0): void {
        const ctx = this.ctx;
        const L = rankingLayout(layout, h, bleed, false);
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
        enter(ctx, 'bar', () => ornateTitle(ctx, 'FRIENDS', W, t, L.tall));
        enter(ctx, 'panels', () => {
            ctx.save();
            ctx.translate(L.x, L.y);
            ctx.scale(1 / UNIT, 1 / UNIT);
            rankFrame(ctx, L.main, 44, t, 1.1);
            drawFriends(ctx, v, L, t);
            ctx.restore();
        });
        enter(ctx, 'hint', () =>
            keyHints(
                ctx,
                [
                    [['TAB'], 'PAGES'],
                    [['▲', '▼'], 'CHOOSE'],
                    [['ENTER'], 'ACTIONS'],
                    [['ESC'], 'BACK'],
                ],
                W / 2,
                touch
                    ? [
                          [['TAP'], 'A FRIEND OR BUTTON'],
                          [['BACK'], 'RETURN'],
                      ]
                    : null,
            ),
        );
        ctx.restore();
    }
}

/** Draw the Friends board `v` in the main panel of `L`. */
export function drawFriends(ctx: CanvasRenderingContext2D, v: FriendsView, L: RankingLayout, t: number): void {
    const F = friendsLayout(L, v.page);
    // The page tabs.
    const labels = L.tall
        ? [`FRIENDS ${v.count}/${v.max}`, 'ADD', `REQUESTS ${v.requests}`, 'BLOCKED']
        : [`FRIEND LIST (${v.count}/${v.max})`, 'ADD FRIEND', `REQUESTS (${v.requests})`, 'BLOCKED'];
    F.tabs.forEach((b, i) => {
        const on = FRIENDS_PAGES[i] === v.page;
        capsuleTab(ctx, b.x, b.y, b.w, b.h, on, t);
        pageIcon(ctx, i, b.x + b.h * 0.62, b.y + b.h / 2, b.h * 0.46, on ? '#2a0f04' : '#ffe27a');
        ctx.font = `900 ${b.h * (L.tall ? 0.4 : 0.36)}px ${SANS}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = on ? '#2a0f04' : '#ffffff';
        const tx = b.x + b.h * 0.95,
            tw = b.w - b.h * 0.95 - b.h * 0.4;
        ctx.fillText(labels[i], tx + tw / 2, b.y + b.h * 0.63, tw);
        // A red badge with how many requests are waiting.
        if (i === 2 && v.requests > 0) badge(ctx, b.x + b.w - 14, b.y + 6, v.requests, b.h * 0.42);
    });
    // The page's own top: the search and sort, the add box, or a caption.
    if (v.page === 'list' && F.field && F.side) {
        inputBox(ctx, F.field, v.text, v.live ? '' : 'Search friends by name or ID…', true);
        sortButton(ctx, F.side, v.sort);
    } else if (v.page === 'add' && F.field && F.side) {
        const c = F.caption;
        ctx.textAlign = 'left';
        ctx.font = `900 ${L.tall ? 50 : 56}px ${SANS}`;
        ctx.fillStyle = '#ffe27a';
        ctx.fillText('ADD A FRIEND', c.x + 6, c.y + 54, c.w);
        ctx.font = `700 ${L.tall ? 34 : 38}px ${SANS}`;
        ctx.fillStyle = 'rgba(239,230,255,0.9)';
        ctx.fillText(
            v.code ? `Type their name or ID. Yours is #${v.code}.` : 'Friends need the game server.',
            c.x + 6,
            c.y + 112,
            c.w,
        );
        inputBox(ctx, F.field, v.text, v.live ? '' : 'Name or ID (e.g. #1234)…', false);
        goldButton(ctx, F.side, 'SEND', true, t);
        ctx.textAlign = 'left';
        ctx.font = `900 ${L.tall ? 36 : 40}px ${SANS}`;
        ctx.fillStyle = '#ffe27a';
        ctx.fillText(`SENT REQUESTS (${v.lines.length})`, c.x + 6, F.field.y + F.field.h + 82, c.w);
    } else {
        const c = F.caption;
        ctx.textAlign = 'left';
        ctx.font = `800 ${L.tall ? 36 : 40}px ${SANS}`;
        ctx.fillStyle = 'rgba(239,230,255,0.9)';
        const n = v.lines.length;
        const text =
            v.page === 'requests'
                ? n
                    ? `${n} ${n === 1 ? 'player wants' : 'players want'} to be your friend`
                    : 'No requests right now'
                : n
                  ? `You've blocked ${n} ${n === 1 ? 'player' : 'players'}: they can't ask you or message you`
                  : "You haven't blocked anyone";
        ctx.fillText(text, c.x + 6, c.y + 44, c.w);
    }
    // The lines in view.
    const shown = v.lines.slice(v.start, v.start + F.lines.length);
    if (!shown.length && v.message) message(ctx, v.message, F, L);
    shown.forEach((line, k) => {
        const i = v.start + k,
            b = F.lines[k];
        lineRow(ctx, line, b, F.buttons[k], v.page, i === v.cursor, i % 2 === 1, L.tall, t);
    });
    // The scroll bar, when there's more than fits.
    const n = F.lines.length,
        max = Math.max(0, v.lines.length - n);
    if (max > 0) {
        arrowButton(ctx, F.up, -1, v.start > 0);
        arrowButton(ctx, F.down, 1, v.start < max);
        const b = F.bar;
        ctx.fillStyle = 'rgba(20,10,44,0.8)';
        roundRect(ctx, b.x, b.y, b.w, b.h, b.w / 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(214,170,255,0.6)';
        ctx.lineWidth = 3;
        ctx.stroke();
        const th = Math.max(70, (b.h * n) / v.lines.length);
        const g = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0);
        g.addColorStop(0, '#ffe9a0');
        g.addColorStop(1, '#e09a2c');
        ctx.fillStyle = g;
        roundRect(ctx, b.x + 7, b.y + 6 + ((b.h - 12 - th) * v.start) / max, b.w - 14, th, (b.w - 14) / 2);
        ctx.fill();
    }
    foot(ctx, v, F.foot, L.tall);
    // The ⋯ menu over everything.
    if (v.menu) {
        const slot = v.menu.line - v.start;
        if (slot >= 0 && slot < F.lines.length) {
            const items = menuItems(L, F, slot, v.menu.items.length);
            const all = {
                x: items[0].x,
                y: items[0].y,
                w: items[0].w,
                h: items[items.length - 1].y + items[items.length - 1].h - items[0].y,
            };
            glassPanel(ctx, all.x - 10, all.y - 10, all.w + 20, all.h + 20, 26);
            ctx.strokeStyle = goldGradient(ctx, all.y, all.y + all.h);
            ctx.lineWidth = 4;
            roundRect(ctx, all.x - 10, all.y - 10, all.w + 20, all.h + 20, 26);
            ctx.stroke();
            items.forEach((b, i) => {
                const on = i === v.menu!.index,
                    label = v.menu!.items[i];
                if (on) {
                    ctx.fillStyle = 'rgba(255,212,92,0.25)';
                    roundRect(ctx, b.x, b.y + 4, b.w, b.h - 8, (b.h - 8) / 2);
                    ctx.fill();
                }
                ctx.textAlign = 'left';
                ctx.font = `800 ${b.h * 0.42}px ${SANS}`;
                const danger = /BLOCK|REMOVE|CONFIRM/.test(label) && !label.includes('UNBLOCK');
                ctx.fillStyle = danger ? '#ff9db0' : on ? '#ffe27a' : '#ffffff';
                ctx.fillText(label, b.x + 30, b.y + b.h * 0.64, b.w - 50);
            });
        }
    }
}

/** One line: the star of a favourite, the avatar, the name, the level and where they are, and its buttons. */
function lineRow(
    ctx: CanvasRenderingContext2D,
    line: FriendLine,
    b: Box,
    buttons: Box[],
    page: FriendsPage,
    on: boolean,
    odd: boolean,
    tall: boolean,
    t: number,
): void {
    if (on) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,150,255,0.3)';
        ctx.lineWidth = 16 + 4 * Math.sin(t * 5);
        roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
        ctx.stroke();
        ctx.restore();
    }
    ctx.fillStyle = odd ? 'rgba(130,70,230,0.28)' : 'rgba(40,16,86,0.55)';
    roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
    ctx.fill();
    if (on) {
        ctx.strokeStyle = 'rgba(255,214,255,0.95)';
        ctx.lineWidth = 4;
        ctx.stroke();
    }
    const cy = b.y + b.h / 2;
    const starX = b.x + (tall ? 40 : 50);
    if (line.favorite) star(ctx, starX, cy, tall ? 26 : 30);
    const r = b.h * (tall ? 0.38 : 0.42);
    const ax = starX + (tall ? 30 : 40) + r;
    medal(ctx, { rank: 0, name: line.name, avatar: line.avatar, trophies: 0, me: false }, ax, cy, r, TONES[0], t, true);
    const nameX = ax + r + 28,
        end = buttons.length ? buttons[0].x - 24 : b.x + b.w - 30;
    ctx.textAlign = 'left';
    if (tall) {
        // Two lines: the name, then the level and where they are.
        ctx.font = `800 ${b.h * 0.33}px ${SANS}`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(line.name, nameX, b.y + b.h * 0.44, end - nameX);
        ctx.font = `800 ${b.h * 0.26}px ${SANS}`;
        ctx.fillStyle = '#ffe27a';
        const lv = `Lv. ${line.level}`;
        ctx.fillText(lv, nameX, b.y + b.h * 0.8);
        const lw = ctx.measureText(lv).width;
        statusText(ctx, line, nameX + lw + 22, b.y + b.h * 0.8, b.h * 0.26, end - nameX - lw - 22);
    } else {
        ctx.font = `800 ${b.h * 0.4}px ${SANS}`;
        ctx.fillStyle = '#ffffff';
        const lvX = b.x + b.w * 0.32;
        ctx.fillText(line.name, nameX, cy + b.h * 0.14, lvX - nameX - 20);
        // The level on a dark gold-edged pill, then where they are.
        const pw = 150,
            ph = b.h * 0.54;
        ctx.fillStyle = '#12082a';
        roundRect(ctx, lvX, cy - ph / 2, pw, ph, ph / 2);
        ctx.fill();
        ctx.strokeStyle = goldGradient(ctx, cy - ph / 2, cy + ph / 2);
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.font = `900 ${ph * 0.52}px ${SANS}`;
        ctx.fillStyle = '#ffe27a';
        ctx.fillText(`Lv. ${line.level}`, lvX + pw / 2, cy + ph * 0.19, pw - 16);
        statusText(ctx, line, lvX + pw + 40, cy + b.h * 0.13, b.h * 0.34, end - lvX - pw - 40);
    }
    buttons.forEach((bb, i) => lineButton(ctx, LINE_BUTTONS[page][i], bb, line, t));
}

/** Where a friend is (or what a line is), after a dot in its colour. */
function statusText(
    ctx: CanvasRenderingContext2D,
    line: FriendLine,
    x: number,
    y: number,
    size: number,
    room: number,
): void {
    if (room < 40) return;
    ctx.fillStyle = line.statusColor;
    ctx.beginPath();
    ctx.arc(x + size * 0.36, y - size * 0.34, size * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = `800 ${size}px ${SANS}`;
    ctx.fillText(line.status, x + size * 0.95, y, room - size);
}

/** A line's button over `b`: a round gold chat, gift or ⋯ button, or a capsule with a word (ACCEPT, UNBLOCK…). */
function lineButton(ctx: CanvasRenderingContext2D, kind: string, b: Box, line: FriendLine, t: number): void {
    if (kind === 'chat' || kind === 'gift' || kind === 'more') {
        const dim = kind === 'gift' && line.giftSent;
        ctx.save();
        if (dim) ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#1a0b36';
        roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
        ctx.fill();
        ctx.strokeStyle = goldGradient(ctx, b.y, b.y + b.h);
        ctx.lineWidth = 4;
        ctx.stroke();
        const cx = b.x + b.w / 2,
            cy = b.y + b.h / 2,
            s = b.h * 0.5;
        if (kind === 'chat') chatIcon(ctx, cx, cy, s);
        else if (kind === 'gift') giftIcon(ctx, cx, cy, s);
        else
            for (const dx of [-1, 0, 1]) {
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(cx + dx * s * 0.36, cy, s * 0.11, 0, Math.PI * 2);
                ctx.fill();
            }
        ctx.restore();
        return;
    }
    const gold = kind === 'accept' || kind === 'unblock';
    goldButton(
        ctx,
        b,
        { accept: 'ACCEPT', decline: 'DECLINE', unblock: 'UNBLOCK', cancel: 'CANCEL' }[kind] ?? kind,
        gold,
        t,
    );
}

/** A capsule button with a word on it: gold, or violet. */
function goldButton(ctx: CanvasRenderingContext2D, b: Box, label: string, gold: boolean, t: number): void {
    capsuleTab(ctx, b.x, b.y, b.w, b.h, gold, t);
    ctx.textAlign = 'center';
    ctx.font = `900 ${b.h * 0.4}px ${SANS}`;
    ctx.fillStyle = gold ? '#2a0f04' : '#ffffff';
    ctx.fillText(label, b.x + b.w / 2, b.y + b.h * 0.64, b.w - b.h * 0.6);
    if (gold) shine(ctx, () => roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2), b.x, b.y, b.w, b.h, t, b.x * 0.01, 6);
}

/**
 * A text box over `b` (the page lays a real input over it, which shows what's typed while it has the focus), with a
 * magnifier for a search; shows `text`, or a hint while it's empty.
 */
function inputBox(ctx: CanvasRenderingContext2D, b: Box, text: string, hint: string, search: boolean): void {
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
    ctx.textAlign = 'left';
    ctx.font = `700 ${b.h * 0.4}px ${SANS}`;
    ctx.fillStyle = text ? '#ffffff' : 'rgba(224,214,255,0.55)';
    ctx.fillText(text || hint, x, b.y + b.h * 0.64, b.x + b.w - x - b.h * 0.4);
}

/** The text box's inside, in view units (where the page lays its input), for the field `b` in view units. */
export function fieldInside(b: Box, search: boolean): Box {
    const left = b.h * 0.45 + (search ? b.h * 0.64 : 0);
    return { x: b.x + left, y: b.y + b.h * 0.12, w: b.w - left - b.h * 0.4, h: b.h * 0.76 };
}

/** The sort button: how the list is sorted, and a ▼. */
function sortButton(ctx: CanvasRenderingContext2D, b: Box, sort: string): void {
    ctx.fillStyle = '#1a0b36';
    roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
    ctx.fill();
    ctx.strokeStyle = goldGradient(ctx, b.y, b.y + b.h);
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `900 ${b.h * 0.34}px ${SANS}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(sort, b.x + (b.w - b.h * 0.6) / 2 + b.h * 0.1, b.y + b.h * 0.62, b.w - b.h * 1.2);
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

/** The strip along the foot: the player's friend code and stardust, and the latest news (good in gold, else pink). */
function foot(ctx: CanvasRenderingContext2D, v: FriendsView, b: Box, tall: boolean): void {
    ctx.fillStyle = 'rgba(18,8,42,0.7)';
    roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(214,170,255,0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();
    const size = b.h * 0.42,
        cy = b.y + b.h * 0.64;
    ctx.font = `800 ${size}px ${SANS}`;
    ctx.textAlign = 'left';
    const left = v.code ? `YOUR ID #${v.code}` : 'OFFLINE';
    ctx.fillStyle = '#ffe27a';
    ctx.fillText(left, b.x + 34, cy);
    let x = b.x + 34 + ctx.measureText(left).width + 40;
    // A sparkle and the stardust gifts have brought.
    sparkleIcon(ctx, x + size * 0.5, b.y + b.h / 2, size * 0.6);
    x += size * 1.2;
    ctx.fillStyle = '#ffffff';
    const dust = `${v.stardust.toLocaleString('en-US')}${tall ? '' : ' STARDUST'}`;
    ctx.fillText(dust, x, cy);
    x += ctx.measureText(dust).width + 40;
    if (v.note) {
        ctx.textAlign = 'right';
        ctx.fillStyle = v.noteGood ? '#c8f55a' : '#ff9db0';
        ctx.font = `800 ${size * 0.92}px ${SANS}`;
        ctx.fillText(v.note, b.x + b.w - 34, cy, b.x + b.w - 34 - x);
    }
}

/** A line or two in the lines' place (loading, no server, nobody here yet). */
function message(ctx: CanvasRenderingContext2D, text: string, F: FriendsLayout, L: RankingLayout): void {
    const first = F.lines[0],
        last = F.lines[F.lines.length - 1];
    const cx = first.x + first.w / 2,
        cy = (first.y + last.y + last.h) / 2;
    ctx.textAlign = 'center';
    text.split('\n').forEach((l, i) => {
        ctx.font = i ? `italic 700 ${L.tall ? 36 : 42}px ${SANS}` : `900 ${L.tall ? 46 : 54}px ${SANS}`;
        ctx.fillStyle = i ? 'rgba(239,230,255,0.9)' : '#ffe27a';
        ctx.fillText(l, cx, cy - 20 + i * 64, first.w - 60);
    });
}

/** A small red badge with a count, its top right corner at (x, y), `d` across. */
function badge(ctx: CanvasRenderingContext2D, x: number, y: number, n: number, d: number): void {
    const cx = x - d / 2,
        cy = y + d / 2;
    ctx.fillStyle = '#e8304a';
    ctx.beginPath();
    ctx.arc(cx, cy, d / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = d * 0.08;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `900 ${d * 0.62}px ${SANS}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(n > 9 ? '9+' : String(n), cx, cy + d * 0.22);
}

/** A gold five-pointed star (a favourite) `s` across, centred on (x, y). */
function star(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2,
            r = i % 2 ? s * 0.42 : s;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -s, 0, s);
    g.addColorStop(0, '#fff4c0');
    g.addColorStop(0.5, '#f2b53a');
    g.addColorStop(1, '#a8600e');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#2a1006';
    ctx.lineWidth = s * 0.12;
    ctx.stroke();
    ctx.restore();
}

/** A speech bubble `s` across, centred on (x, y), in light gold. */
function chatIcon(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
    ctx.fillStyle = '#ffe9a0';
    ctx.beginPath();
    ctx.ellipse(x, y - s * 0.08, s * 0.62, s * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - s * 0.3, y + s * 0.2);
    ctx.lineTo(x - s * 0.46, y + s * 0.52);
    ctx.lineTo(x - s * 0.04, y + s * 0.3);
    ctx.closePath();
    ctx.fill();
}

/** A wrapped gift `s` across, centred on (x, y): a gold box with a red ribbon and bow. */
function giftIcon(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
    ctx.fillStyle = '#f2b53a';
    ctx.fillRect(x - s * 0.5, y - s * 0.12, s, s * 0.6);
    ctx.fillStyle = '#ffd45c';
    ctx.fillRect(x - s * 0.58, y - s * 0.32, s * 1.16, s * 0.24);
    ctx.fillStyle = '#e8304a';
    ctx.fillRect(x - s * 0.09, y - s * 0.32, s * 0.18, s * 0.8);
    ctx.beginPath();
    ctx.ellipse(x - s * 0.2, y - s * 0.42, s * 0.2, s * 0.12, -0.5, 0, Math.PI * 2);
    ctx.ellipse(x + s * 0.2, y - s * 0.42, s * 0.2, s * 0.12, 0.5, 0, Math.PI * 2);
    ctx.fill();
}

/** A four-pointed sparkle `s` across, centred on (x, y), for stardust. */
function sparkleIcon(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
    ctx.fillStyle = '#ffe9a0';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 - Math.PI / 2,
            r = i % 2 ? s * 0.22 : s;
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
}

/**
 * A page tab's icon `s` across centred on (x, y) in `ink`: two people (the list), a person with a plus (add), an
 * envelope (requests) or a barred circle (blocked).
 */
function pageIcon(ctx: CanvasRenderingContext2D, i: number, x: number, y: number, s: number, ink: string): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 20, s / 20);
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (i === 0 || i === 1) {
        const people: [number, number][] =
            i === 0
                ? [
                      [-4, 0.85],
                      [4, 1],
                  ]
                : [[-2, 1]];
        for (const [px, k] of people) {
            ctx.globalAlpha = k === 1 ? 1 : 0.75;
            ctx.beginPath();
            ctx.arc(px, -4, 3.6 * k, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(px, 6, 6.5 * k, 5 * k, 0, Math.PI, 0);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
        if (i === 1) {
            ctx.beginPath();
            ctx.moveTo(7, 1);
            ctx.lineTo(7, 9);
            ctx.moveTo(3, 5);
            ctx.lineTo(11, 5);
            ctx.stroke();
        }
    } else if (i === 2) {
        ctx.strokeRect(-9, -6, 18, 13);
        ctx.beginPath();
        ctx.moveTo(-9, -6);
        ctx.lineTo(0, 2);
        ctx.lineTo(9, -6);
        ctx.stroke();
    } else {
        ctx.beginPath();
        ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
        ctx.moveTo(-6, -6);
        ctx.lineTo(6, 6);
        ctx.stroke();
    }
    ctx.restore();
}
