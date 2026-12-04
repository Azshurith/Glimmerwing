// The lobby, the game's main menu: a purple night over a still lake, a great planet rising behind the stage you've
// reached, which floats in the middle as an island (its scenery on top, cliffs below, rings of light on the water
// under it), with ◀ STAGE · NAME ▶ under it to look at the other stages you've opened (a tap on the island or the
// plate opens the trophy road). An ornate bar along the bottom holds Characters and Maps, a big winged PLAY in the
// middle (which opens the mode picker) and Guild and Settings; the player's plate sits at the top left (a tap opens
// Profile) with the Ranking's round button beside it, the counters at the top right, World chat's latest lines at
// the bottom left (a tap opens the chat panel, the page's #chat) and friends down the right (a tab on the right edge
// on a phone).
import * as C from '@/core/config';
import { fairyById } from '@/data/characters';
import { frameById } from '@/data/looks';
import { mapById } from '@/data/maps';
import type { Layout, LobbyView, MapTheme, TitleAction } from '@/types';
import { arcadeText, slanted, sparkle } from '@/render/draw';
import { drawTrophy } from '@/render/icons';
import { ARCADE, SANS, TITLE } from '@/render/theme';
import { drawBadge, drawEmblem, hexA, roundRect } from './emblems';
import { featherTitle } from './heading';
import { tallMenuFit } from './menu-fit';
import { capsuleTab, drawMedal } from './profile-screen';
import { enter } from '@/render/transition';
import { STAGES } from '@/data/stages';
import { drawPadlock } from './map-screen';
import { shine } from './kit';
import { frameCrest } from './roster-screen';
import { drawFlowers, drawNight, goldGradient, keyHints, ornateTitle, pointed } from './ornate';

/** A box, in design or view units. */
export interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}

/** The other screens, in the bottom bar's order (two either side of PLAY). */
export const LOBBY_NAV: { action: TitleAction; label: string; sub: string; color: string }[] = [
    { action: 'characters', label: 'CHARACTERS', sub: 'Meet the fairies', color: '#ff9ac8' },
    { action: 'maps', label: 'MAPS', sub: 'Stages and their monsters', color: '#8ff0a0' },
    { action: 'guild', label: 'GUILD', sub: 'Your guild and its friends', color: '#8ff0a0' },
    { action: 'settings', label: 'SETTINGS', sub: 'Sound, display, keys', color: '#c9b8ff' },
];

/**
 * The round button beside the player's plate: the Ranking. (The match history is on Profile, which the plate opens;
 * the friend list opens from the friends panel; the guide from Settings.)
 */
export const LOBBY_QUICK = [
    { id: 'ranking', label: 'RANKING', color: '#ffd45c' },
    { id: 'friends', label: 'FRIENDS', color: '#7fc8ff' },
] as const;

/** Paints a map's scenery over a rectangle, in the current transform. */
type StagePainter = (map: string, x: number, y: number, w: number, h: number) => void;

/** The stage shown on each mode's card, in LOBBY_MODES order (Story, VS CPU, Endless, Online, 2 Players). */
const MODE_MAPS = ['space', 'forest', 'volcano', 'castle', 'beach'] as const;

/**
 * The mode picker's cards in a view `W` × `H`, in LOBBY_MODES order. In landscape VS CPU and Online Play stand big
 * in the middle of a row, Endless and 2 Players smaller either side, and Story Mode as a slim plate under the row;
 * on a phone the two big ones side by side, the two small ones under them, then Story Mode.
 */
function pickerCards(W: number, H: number, tall: boolean): Box[] {
    if (tall) {
        const gap = 8,
            cw = (W - 12 - gap) / 2,
            bigH = 150,
            smallH = 112,
            storyH = 36;
        const total = bigH + gap + smallH + gap + storyH;
        const y0 = Math.max(80, Math.round((H - total) / 2) + 6);
        const x0 = 6,
            x1 = 6 + cw + gap,
            y1 = y0 + bigH + gap,
            y2 = y1 + smallH + gap;
        return [
            { x: x0, y: y2, w: W - 12, h: storyH },
            { x: x0, y: y0, w: cw, h: bigH },
            { x: x0, y: y1, w: cw, h: smallH },
            { x: x1, y: y0, w: cw, h: bigH },
            { x: x1, y: y1, w: cw, h: smallH },
        ];
    }
    const gap = 8,
        sw = 86,
        bw = 114,
        bh = 154,
        sh = 126;
    const rowW = 2 * sw + 2 * bw + 3 * gap;
    const x0 = W / 2 - rowW / 2,
        y0 = 64;
    const sy = y0 + (bh - sh) / 2;
    return [
        { x: x0, y: y0 + bh + gap, w: rowW, h: 30 },
        { x: x0 + sw + gap, y: y0, w: bw, h: bh },
        { x: x0, y: sy, w: sw, h: sh },
        { x: x0 + sw + gap + bw + gap, y: y0, w: bw, h: bh },
        { x: x0 + rowW - sw, y: sy, w: sw, h: sh },
    ];
}

/** How far apart two stages' cards are on the trophy road, in design units. */
const ROAD_STAGE = 250;
/** A stage card's height on the trophy road, in design units. */
const ROAD_CARD_H = 150;

/**
 * The trophy road's geometry for a view `H` tall: where on screen the road's start sits (`anchor`, scrolled to 0),
 * how far apart the stages are, and how far up it scrolls (the last stage's gate under the heading).
 */
export function roadGeometry(layout: Layout, H: number): { anchor: number; step: number; max: number } {
    const anchor = H - (layout === 'tall' ? 150 : 112);
    // Scrolled all the way, the last card sits under the heading with room above it for the player's plate.
    const top = layout === 'tall' ? 190 : 150;
    return { anchor, step: ROAD_STAGE, max: Math.max(0, (STAGES.length - 1) * ROAD_STAGE - anchor + top) };
}

/**
 * The trophy road's scroll bar's track inside `bar` (the box between its arrows), its thumb's length (at least 18
 * design units, `s` being how many view units a design unit is) and how far it runs.
 */
export function roadThumb(bar: Box, s: number): { track0: number; track1: number; span: number; thumb: number } {
    const track0 = bar.y + 12 * s,
        track1 = bar.y + bar.h - 12 * s,
        span = track1 - track0;
    return { track0, track1, span, thumb: Math.max(18 * s, span * 0.22) };
}

/** Where `trophies` sit on the trophy road, in design units up from its start (the first stage's gate). */
export function roadAt(trophies: number): number {
    for (let k = 0; k < STAGES.length - 1; k++) {
        const a = STAGES[k].trophies,
            b = STAGES[k + 1].trophies;
        if (trophies < b) return (k + Math.max(0, trophies - a) / (b - a)) * ROAD_STAGE;
    }
    const last = STAGES[STAGES.length - 1].trophies;
    return (STAGES.length - 1 + Math.min(0.4, (trophies - last) / 2000)) * ROAD_STAGE;
}

/** Where everything on the lobby sits. */
export interface LobbyLayout {
    /** The PLAY button, and over everything once it's pressed, the mode picker's tiles and its close button. */
    play: Box;
    tiles: Box[];
    close: Box;
    /** The bottom bar, and the four other screens in it (two either side of PLAY). */
    bar: Box;
    nav: Box[];
    /** The player's plate (a tap opens Profile), and the round Ranking button beside it. */
    plate: Box;
    quick: Box[];
    /** The stage plate under the island and its arrows; the island itself (a tap opens the road); the road's OK. */
    road: Box;
    prev: Box;
    next: Box;
    isle: Box;
    roadOk: Box;
    /** The trophy road's scroll bar: its track, from the arrow at its top to the one at its foot. */
    roadBar: Box;
    /** World chat's ticker (a tap opens the panel), and where the panel opens: the whole height, at the left. */
    ticker: Box;
    chat: Box;
    /**
     * The friends panel: down the right in landscape; on a phone the whole screen, sliding in from the right when the
     * FRIENDS button beside RANKING is tapped, with its ✕ (`friendsClose`, null in landscape) to close it again.
     */
    friends: Box;
    friendsClose: Box | null;
    /** The island: the centre of its top and how wide it is. */
    island: { x: number; y: number; r: number };
}

/**
 * The bottom bar's four screens, two either side of PLAY, as boxes splitting each half's visible room evenly: from
 * just inside its pointed end (`tip` in) to the edge of PLAY's setting (`inner` out from PLAY's face), so each
 * button sits centred in its share and the divider between the two falls in the middle.
 */
function barSlots(bar: Box, play: Box, tip: number, inner: number): Box[] {
    const lx0 = bar.x + tip,
        lw = (play.x - inner - lx0) / 2,
        rx0 = play.x + play.w + inner,
        rw = (bar.x + bar.w - tip - rx0) / 2;
    return [
        { x: lx0, y: bar.y, w: lw, h: bar.h },
        { x: lx0 + lw, y: bar.y, w: lw, h: bar.h },
        { x: rx0, y: bar.y, w: rw, h: bar.h },
        { x: rx0 + rw, y: bar.y, w: rw, h: bar.h },
    ];
}

/**
 * The lobby's boxes in its design units: the usual 504-wide view reaching `bleed` past each side in landscape, or
 * the tall view `H` high on a phone.
 */
function designLayout(layout: Layout, H: number, bleed: number): LobbyLayout {
    if (layout === 'tall') {
        const W = C.TALL_W;
        // The sides keep to the screen's edges, however much wider than the design it is (`bleed`).
        const L = -bleed,
            R = W + bleed;
        const iy = Math.round(H * 0.33);
        const road = { x: W / 2 - 66, y: iy + 122, w: 132, h: 17 };
        // The four screens share the bar evenly, PLAY raised above its middle (a phone is too narrow for five
        // across), with room between it and the bar under it and the ticker over it.
        const bar = { x: L + 3, y: H - 54, w: R - L - 6, h: 50 };
        const play = { x: W / 2 - 60, y: bar.y - 52, w: 120, h: 38.5 };
        return {
            play,
            tiles: pickerCards(W, H, true),
            close: { x: R - 40, y: 44, w: 32, h: 32 },
            bar,
            nav: [0, 1, 2, 3].map(i => ({
                x: bar.x + 10 + (i * (bar.w - 20)) / 4,
                y: bar.y,
                w: (bar.w - 20) / 4,
                h: bar.h,
            })),
            plate: { x: L + 4, y: 3, w: 170, h: 34 },
            // RANKING and FRIENDS side by side after the plate.
            quick: LOBBY_QUICK.map((_, i) => ({ x: L + 180 + i * 38, y: 5, w: 30, h: 30 })),
            road,
            prev: { x: road.x - 26, y: road.y - 3, w: 22, h: 23 },
            next: { x: road.x + road.w + 4, y: road.y - 3, w: 22, h: 23 },
            isle: { x: W / 2 - 100, y: iy - 44, w: 200, h: 140 },
            roadOk: { x: W / 2 - 60, y: H - 54, w: 120, h: 38 },
            roadBar: { x: R - 12 - 3.5, y: 76, w: 7, h: H - 70 - 76 },
            ticker: { x: L + 8, y: H - 186, w: R - L - 16, h: 46 },
            chat: { x: L, y: 0, w: R - L, h: H },
            // The drawer's list, under its heading (the drawer itself is the screen less a small margin).
            friends: { x: L + 8, y: 46, w: R - L - 16, h: H - 56 },
            friendsClose: { x: R - 40, y: 10, w: 28, h: 28 },
            island: { x: W / 2, y: iy, r: 96 },
        };
    }
    const W = C.VIEW_W,
        L = -bleed + 6,
        R = W + bleed - 6;
    // On a screen no wider than the usual view (a small or squarer window) the sides and the island draw in a little.
    const compact = bleed < 40;
    const side = compact ? 116 : 128,
        isle = compact ? 80 : 90;
    const road = { x: W / 2 - 64, y: 208, w: 128, h: 17 };
    // The bar along the foot, kept clear of the key hints under it (which sit at the same height on every screen),
    // with PLAY's gold capsule standing a little proud of it in the middle.
    const bar = { x: L + 14, y: 255, w: R - L - 28, h: 34 };
    const play = { x: W / 2 - 68, y: bar.y - 3, w: 136, h: 38 };
    return {
        play,
        tiles: pickerCards(W, H, false),
        close: { x: R - 34, y: 34, w: 28, h: 28 },
        bar,
        // The halves' points are 18 long; PLAY's setting stands about 8 out from its face.
        nav: barSlots(bar, play, 20, 10),
        plate: { x: L - 2, y: 2, w: compact ? 160 : 176, h: 40 },
        // RANKING only: the friends panel down the right holds the friends.
        quick: LOBBY_QUICK.slice(0, 1).map((_, i) => ({ x: L + (compact ? 164 : 180) + i * 36, y: 6, w: 32, h: 32 })),
        road,
        prev: { x: road.x - 24, y: road.y - 3, w: 20, h: 23 },
        next: { x: road.x + road.w + 4, y: road.y - 3, w: 20, h: 23 },
        isle: { x: W / 2 - isle, y: 104 - isle * 0.45, w: isle * 2, h: isle * 1.2 },
        roadOk: { x: W / 2 - 56, y: C.VIEW_H - 40, w: 112, h: 32 },
        roadBar: { x: R + 6 - 16 - 3.5, y: 50, w: 7, h: C.VIEW_H - 36 - 50 },
        ticker: { x: L, y: 186, w: side + 10, h: 56 },
        chat: { x: -bleed, y: 0, w: Math.max(210, Math.min(280, W / 2 - 108 + bleed)), h: C.VIEW_H },
        friends: { x: R - side, y: 36, w: side, h: 206 },
        friendsClose: null,
        island: { x: W / 2, y: 104, r: isle },
    };
}

/** The lobby's boxes in view units: the tap targets, and where the page puts the chat panel. */
export function lobbyLayout(layout: Layout, h: number = C.TALL_H, bleed = 0): LobbyLayout {
    if (layout !== 'tall') return designLayout(layout, C.VIEW_H, bleed);
    const f = tallMenuFit(h);
    const d = designLayout(layout, f.h, f.bleed);
    const view = (b: Box) => ({ x: f.x + b.x * f.s, y: b.y * f.s, w: b.w * f.s, h: b.h * f.s });
    return {
        ...d,
        play: view(d.play),
        tiles: d.tiles.map(view),
        close: view(d.close),
        bar: view(d.bar),
        nav: d.nav.map(view),
        plate: view(d.plate),
        quick: d.quick.map(view),
        road: view(d.road),
        prev: view(d.prev),
        next: view(d.next),
        isle: view(d.isle),
        roadOk: view(d.roadOk),
        roadBar: view(d.roadBar),
        ticker: view(d.ticker),
        chat: view(d.chat),
        friends: view(d.friends),
        friendsClose: d.friendsClose && view(d.friendsClose),
    };
}

/** The friends panel's lines (as many of `n` friends as fit), in the panel `b`'s units. */
export function friendRows(b: Box, n: number): Box[] {
    const fit = Math.max(0, Math.floor((b.h - 46) / 26));
    return Array.from({ length: Math.min(n, fit) }, (_, i) => ({
        x: b.x + 6,
        y: b.y + 18 + i * 26,
        w: b.w - 12,
        h: 26,
    }));
}

/** The friends panel's three buttons along its foot (the list, add, requests), in the panel `b`'s units. */
export function friendButtons(b: Box): Box[] {
    const by = b.y + b.h - 16;
    return [0, 1, 2].map(i => ({ x: b.x + b.w * (0.2 + i * 0.3) - 10, y: by - 10, w: 20, h: 20 }));
}

/** The lobby. */
export class LobbyScreen {
    /** Draw on `ctx`. */
    constructor(private ctx: CanvasRenderingContext2D) {}

    /**
     * Draw the lobby. `stage` paints a map's scenery over a rectangle, and `tile` the same for the mode picker's
     * tiles (from a picture refreshed now and then, as five sceneries a frame would be too slow); `bleed` is how far
     * a widened landscape view reaches past each side.
     */
    draw(
        v: LobbyView,
        t: number,
        layout: Layout,
        h: number,
        bleed: number,
        stage: StagePainter,
        tile: StagePainter = stage,
    ): void {
        const ctx = this.ctx;
        const tall = layout === 'tall';
        ctx.save();
        let W: number = C.VIEW_W,
            H: number = C.VIEW_H;
        if (tall) {
            const f = tallMenuFit(h);
            ctx.translate(f.x, 0);
            ctx.scale(f.s, f.s);
            bleed = f.bleed;
            W = C.TALL_W;
            H = f.h;
        }
        const lay = designLayout(layout, H, bleed);
        const theme = mapById(v.map);
        const isle = lay.island;
        // Coming in from another screen, the bars and buttons pop in first, then the night rises out of the dark,
        // then the panels slide in (see render/transition.ts).
        enter(ctx, 'bg', () => {
            const horizon = tall ? isle.y + isle.r * 1.05 : isle.y + isle.r * 1.15;
            drawNight(ctx, t, -bleed - 2, W + 2 * bleed + 4, H, {
                planet: { x: isle.x + isle.r * 0.15, y: isle.y - isle.r * 0.42, r: isle.r * 0.72 },
                horizon,
                art: 'lake',
            });
            drawFlowers(ctx, -bleed + 14, H - 14, tall ? 0.9 : 1.1, t, 0);
            drawFlowers(ctx, W + bleed - 14, H - 14, tall ? 0.9 : 1.1, t, 3);
        });
        if (theme) enter(ctx, 'panels', () => this.island(v.map, theme, isle, t, stage), { dx: 0, dy: 14 });
        enter(ctx, 'buttons', () => this.stagePlate(v, lay, t), { box: lay.road, i: 3 });
        enter(ctx, 'bar', () => this.header(v, lay.plate, t, W, bleed, tall));
        // The round buttons beside the plate, each named under it.
        lay.quick.forEach((b, i) =>
            enter(
                ctx,
                'buttons',
                () => {
                    this.quickPill(b, i, t, true);
                    ctx.textAlign = 'center';
                    ctx.font = `800 ${tall ? 5.5 : 6}px ${SANS}`;
                    ctx.lineJoin = 'round';
                    ctx.lineWidth = 2;
                    ctx.strokeStyle = 'rgba(20,6,40,0.9)';
                    ctx.strokeText(LOBBY_QUICK[i].label, b.x + b.w / 2, b.y + b.h + 7);
                    ctx.fillStyle = '#ffe9a0';
                    ctx.fillText(LOBBY_QUICK[i].label, b.x + b.w / 2, b.y + b.h + 7);
                    // Friend requests waiting, as a red count on FRIENDS.
                    if (LOBBY_QUICK[i].id === 'friends' && v.requests > 0) {
                        const x = b.x + b.w - 3,
                            y = b.y + 4;
                        ctx.fillStyle = '#e8304a';
                        ctx.beginPath();
                        ctx.arc(x, y, 5, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.font = `900 6px ${SANS}`;
                        ctx.fillStyle = '#ffffff';
                        ctx.fillText(v.requests > 9 ? '9+' : String(v.requests), x, y + 2.2);
                    }
                },
                { box: b, i },
            ),
        );
        enter(ctx, 'panels', () => this.ticker(v, lay.ticker, t), { dx: -22 });
        if (!lay.friendsClose) enter(ctx, 'panels', () => this.friends(v, lay.friends, t), { dx: 22 });
        enter(ctx, 'buttons', () => this.bottomBar(v, lay, t, tall), { i: 1, dy: 10 });
        enter(ctx, 'buttons', () => this.playButton(v, lay.play, t, tall), { box: lay.play, i: 2 });
        if (!v.touch && !tall && !v.chatOpen) {
            enter(ctx, 'hint', () =>
                keyHints(
                    ctx,
                    [
                        [['◀', '▶'], 'CHOOSE'],
                        [['▲'], 'STAGES'],
                        [['ENTER'], 'PICK'],
                        [['T'], 'CHAT'],
                        [['P'], 'PROFILE'],
                        [['L'], 'RANKING'],
                    ],
                    isle.x,
                    null,
                    { maxW: 300 },
                ),
            );
        }
        if (lay.friendsClose && v.friendsSlide > 0) this.friendsDrawer(v, lay, lay.friendsClose, t, W, H, bleed);
        if (v.picking) this.modePicker(v, lay, t, tile, W, H, bleed, tall);
        if (v.roadOpen) this.trophyRoad(v, lay, t, stage, W, H, bleed, tall);
        ctx.restore();
    }

    /**
     * The stage as a floating island: a swirl in the clouds below it, cliffs in the map's colours hanging under an
     * oval top that shows the map's own scenery (squashed, as if seen at an angle), a lit rim, a waterfall over
     * the front, and little rocks floating round it.
     */
    private island(
        map: string,
        theme: MapTheme,
        isle: { x: number; y: number; r: number },
        t: number,
        stage: StagePainter,
    ): void {
        const ctx = this.ctx;
        const bob = Math.sin(t * 0.8) * 2.5;
        const cx = isle.x,
            rx = isle.r,
            ry = rx * 0.42,
            cy = isle.y + bob;
        const depth = rx * 0.78;
        const [hl, face, shade, joint] = theme.cliff;
        // The swirl in the clouds below: rings turning slowly.
        ctx.save();
        const sy = isle.y + depth + 26;
        for (let i = 0; i < 4; i++) {
            ctx.strokeStyle = `rgba(120,200,255,${0.55 - i * 0.11})`;
            ctx.lineWidth = 1.4;
            ctx.setLineDash([18 + i * 6, 10]);
            ctx.lineDashOffset = (i % 2 ? 1 : -1) * t * (14 - i * 2);
            ctx.beginPath();
            ctx.ellipse(cx, sy, rx * (0.6 + i * 0.32), rx * (0.12 + i * 0.07), 0, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.setLineDash([]);
        const pool = ctx.createRadialGradient(cx, sy, 2, cx, sy, rx * 0.9);
        pool.addColorStop(0, 'rgba(110,190,255,0.35)');
        pool.addColorStop(1, 'rgba(110,190,255,0)');
        ctx.fillStyle = pool;
        ctx.beginPath();
        ctx.ellipse(cx, sy, rx * 0.9, rx * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        // The cliffs: from the oval's sides down to a jagged point, lit on the left.
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx - rx, cy);
        const tips = 9;
        for (let i = 0; i <= tips; i++) {
            const u = i / tips;
            const x = cx - rx + u * rx * 2;
            const sag = Math.sin(u * Math.PI);
            const jag = (i % 2 ? 0.62 : 0.86) + 0.08 * Math.sin(i * 2.7);
            ctx.lineTo(x, cy + ry * 0.6 + depth * sag * jag);
        }
        ctx.lineTo(cx + rx, cy);
        ctx.closePath();
        const cg = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
        cg.addColorStop(0, hl);
        cg.addColorStop(0.35, face);
        cg.addColorStop(1, shade);
        ctx.fillStyle = cg;
        ctx.fill();
        ctx.clip();
        // Strata across the face, and darkness lower down.
        ctx.strokeStyle = hexA(joint, 0.5);
        ctx.lineWidth = 1;
        for (let i = 1; i < 6; i++) {
            ctx.beginPath();
            const y = cy + ry * 0.4 + i * depth * 0.14;
            ctx.moveTo(cx - rx, y);
            for (let x = -rx; x <= rx; x += 12) ctx.lineTo(cx + x, y + Math.sin(x * 0.2 + i) * 2);
            ctx.stroke();
        }
        const dark = ctx.createLinearGradient(0, cy, 0, cy + depth + ry);
        dark.addColorStop(0, 'rgba(20,8,30,0)');
        dark.addColorStop(1, 'rgba(20,8,30,0.7)');
        ctx.fillStyle = dark;
        ctx.fillRect(cx - rx, cy, rx * 2, depth + ry);
        ctx.restore();
        // A waterfall over the front edge, falling into the clouds.
        const wx = cx - rx * 0.32;
        const fall = ctx.createLinearGradient(0, cy + ry * 0.8, 0, cy + depth + 30);
        fall.addColorStop(0, 'rgba(200,240,255,0.85)');
        fall.addColorStop(1, 'rgba(200,240,255,0)');
        ctx.fillStyle = fall;
        ctx.fillRect(wx, cy + ry * 0.8, 6, depth + 10);
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        for (let i = 0; i < 4; i++) {
            const fy = cy + ry * 0.8 + ((t * 40 + i * 17) % (depth * 0.8));
            ctx.fillRect(wx + 1 + (i % 2) * 3, fy, 1, 6);
        }
        // The top: the map's scenery in an oval, squashed to look tilted away, with a lit rim.
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.clip();
        if (theme.terrain === 'islands') this.meadowTop(theme, cx, cy, rx, ry, t);
        else {
            ctx.translate(cx - rx, cy - ry);
            ctx.scale(1, ry / rx);
            stage(map, 0, 0, rx * 2, rx * 2);
        }
        ctx.restore();
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.clip();
        const rim = ctx.createRadialGradient(cx, cy + ry * 0.2, rx * 0.55, cx, cy, rx * 1.05);
        rim.addColorStop(0, 'rgba(0,0,0,0)');
        rim.addColorStop(1, 'rgba(30,10,40,0.55)');
        ctx.fillStyle = rim;
        ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
        // The evening light falling across it.
        const glow = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
        glow.addColorStop(0, 'rgba(255,190,150,0.25)');
        glow.addColorStop(1, 'rgba(120,60,160,0.2)');
        ctx.fillStyle = glow;
        ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
        ctx.restore();
        ctx.strokeStyle = hl;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 0.05, Math.PI * 0.95);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,230,200,0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
        // Rocks floating round it.
        for (let i = 0; i < 5; i++) {
            const a = i * 1.37 + 0.6;
            const rr = 4 + (i % 3) * 3;
            const fx = cx + Math.cos(a) * rx * (1.12 + (i % 2) * 0.18);
            const fy = cy + depth * 0.25 + Math.sin(a) * ry * 1.4 + Math.sin(t * 1.1 + i) * 3;
            ctx.fillStyle = face;
            ctx.beginPath();
            ctx.moveTo(fx - rr, fy);
            ctx.lineTo(fx + rr, fy);
            ctx.lineTo(fx + rr * 0.3, fy + rr * 1.3);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = hl;
            ctx.beginPath();
            ctx.ellipse(fx, fy, rr, rr * 0.38, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        // Sparkles over it.
        ctx.fillStyle = '#fff3d0';
        for (let i = 0; i < 7; i++) {
            const s = Math.max(0, Math.sin(t * 1.8 + i * 1.7));
            sparkle(ctx, cx + Math.cos(i * 2.3) * rx * 0.9, cy - ry - 6 - (i % 3) * 9, 0.8 + 2 * s);
        }
    }

    /**
     * The top of an island map's island (whose own scenery is open sky): a meadow in its top colours, a pond, a
     * cottage and trees in its leaves, flowers dotted about, all set out the same way every time, back to front.
     */
    private meadowTop(theme: MapTheme, cx: number, cy: number, rx: number, ry: number, t: number): void {
        const ctx = this.ctx;
        const [hi, body, tex] = theme.top;
        const g = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
        g.addColorStop(0, body);
        g.addColorStop(1, hi);
        ctx.fillStyle = g;
        ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
        /** A spot on the oval from fixed numbers in [0, 1): (u across, v from back to front). */
        const at = (u: number, v: number) => {
            const a = u * Math.PI * 2,
                d = Math.sqrt(v) * 0.85;
            return { x: cx + Math.cos(a) * rx * d, y: cy + Math.sin(a) * ry * d };
        };
        /** The n-th fixed number in [0, 1). */
        const rnd = (n: number) => {
            const x = Math.sin(n * 12.9898) * 43758.5453;
            return x - Math.floor(x);
        };
        // Tufts of darker grass.
        ctx.fillStyle = tex;
        for (let i = 0; i < 70; i++) {
            const p = at(rnd(i), rnd(i + 100));
            ctx.fillRect(p.x, p.y, 2, 1);
        }
        // A winding path and a pond.
        ctx.strokeStyle = hexA(theme.cone[0], 0.75);
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - rx * 0.7, cy + ry * 0.2);
        ctx.quadraticCurveTo(cx - rx * 0.1, cy - ry * 0.5, cx + rx * 0.2, cy + ry * 0.1);
        ctx.quadraticCurveTo(cx + rx * 0.45, cy + ry * 0.5, cx + rx * 0.75, cy + ry * 0.05);
        ctx.stroke();
        const [deep, water, light] = theme.water;
        const px = cx - rx * 0.35,
            py = cy + ry * 0.35;
        ctx.fillStyle = deep;
        ctx.beginPath();
        ctx.ellipse(px, py, rx * 0.2, ry * 0.26, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = water;
        ctx.beginPath();
        ctx.ellipse(px, py - 1, rx * 0.17, ry * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = light;
        ctx.fillRect(px - rx * 0.08 + Math.sin(t) * 2, py - 3, rx * 0.06, 1);
        // Things standing on it, back to front: trees, a cottage, flowers.
        const things: { x: number; y: number; kind: number }[] = [];
        for (let i = 0; i < 16; i++) {
            const p = at(rnd(i + 200), 0.15 + rnd(i + 300) * 0.85);
            if (Math.hypot((p.x - px) / rx, (p.y - py) / ry) < 0.3) continue;
            things.push({ ...p, kind: i === 3 ? 1 : i % 4 === 0 ? 2 : 0 });
        }
        things.sort((a, b) => a.y - b.y);
        const [dark, mid, lit] = theme.leaves;
        for (const th of things) {
            if (th.kind === 0) {
                const s = 6 + (th.x % 4);
                ctx.fillStyle = theme.trunk;
                ctx.fillRect(th.x - 1, th.y - s * 0.4, 2, s * 0.5);
                ctx.fillStyle = dark;
                ctx.beginPath();
                ctx.arc(th.x, th.y - s * 0.9, s * 0.62, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = mid;
                ctx.beginPath();
                ctx.arc(th.x - 1, th.y - s * 1.0, s * 0.48, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = lit;
                ctx.beginPath();
                ctx.arc(th.x - 2, th.y - s * 1.15, s * 0.22, 0, Math.PI * 2);
                ctx.fill();
            } else if (th.kind === 1) {
                const [r1, r2] = theme.roof;
                ctx.fillStyle = '#f4e6c8';
                ctx.fillRect(th.x - 6, th.y - 7, 12, 7);
                ctx.fillStyle = r1;
                ctx.beginPath();
                ctx.moveTo(th.x - 8, th.y - 6);
                ctx.lineTo(th.x, th.y - 13);
                ctx.lineTo(th.x + 8, th.y - 6);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = r2;
                ctx.fillRect(th.x - 1.5, th.y - 4, 3, 4);
            } else {
                ctx.fillStyle = theme.flower[(th.x | 0) % 2];
                for (let k = 0; k < 4; k++)
                    ctx.fillRect(th.x + (k % 2) * 3 - 2, th.y + Math.floor(k / 2) * 2, 1.5, 1.5);
            }
        }
    }

    /** Whether the game server is reached: a light and a word, right-aligned at `rx`. */
    private online(v: LobbyView, rx: number, cy: number): void {
        const ctx = this.ctx;
        const label = v.online ? 'ONLINE' : 'OFFLINE';
        ctx.font = `5px ${ARCADE}`;
        ctx.textAlign = 'right';
        ctx.fillStyle = v.online ? '#8ff0a0' : '#a99fc8';
        ctx.fillText(label, rx, cy + 2);
        ctx.beginPath();
        ctx.arc(rx - ctx.measureText(label).width - 5, cy, 2.3, 0, Math.PI * 2);
        ctx.fill();
    }

    /** An avatar in its frame's colours: a ring (turning, for a frame earned on the trophy road) round her face. */
    private framedAvatar(fairy: string, frame: string, x: number, y: number, r: number, t: number): void {
        const ctx = this.ctx;
        const f = frameById(frame);
        const [a, b] = f.colors;
        ctx.save();
        if (f.trophies >= 600) {
            ctx.shadowColor = a;
            ctx.shadowBlur = 6 + 2 * Math.sin(t * 3);
        }
        const ring = f.trophies
            ? ctx.createConicGradient(t, x, y)
            : ctx.createLinearGradient(x - r, y - r, x + r, y + r);
        ring.addColorStop(0, a);
        ring.addColorStop(0.5, b);
        ring.addColorStop(1, a);
        ctx.fillStyle = ring;
        ctx.beginPath();
        ctx.arc(x, y, r + 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        drawMedal(ctx, fairyById(fairy), x, y, r, t);
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();
    }

    /**
     * On a phone, the friends drawer: the friends panel over the whole screen, sliding in from the right as the chat
     * slides in from the left, under a FRIENDS heading with a ✕ to close it; the screen behind dims as it comes.
     */
    private friendsDrawer(
        v: LobbyView,
        lay: LobbyLayout,
        close: Box,
        t: number,
        W: number,
        H: number,
        bleed: number,
    ): void {
        const ctx = this.ctx;
        const k = 1 - (1 - v.friendsSlide) ** 3;
        ctx.fillStyle = `rgba(6,2,16,${0.55 * k})`;
        ctx.fillRect(-bleed, 0, W + bleed * 2, H);
        ctx.save();
        ctx.translate((1 - k) * (W + bleed), 0);
        const b = lay.friends;
        const outer = { x: b.x - 4, y: 4, w: b.w + 8, h: b.y + b.h + 4 - 4 };
        lobbyPanel(ctx, outer, 10, t, 3);
        ctx.textAlign = 'left';
        ctx.font = `900 15px ${TITLE}`;
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(20,6,40,0.9)';
        ctx.strokeText('FRIENDS', outer.x + 14, close.y + close.h / 2 + 5);
        ctx.fillStyle = '#ffd86a';
        ctx.fillText('FRIENDS', outer.x + 14, close.y + close.h / 2 + 5);
        // The ✕ in a gold ring.
        const cx = close.x + close.w / 2,
            cy = close.y + close.h / 2,
            r = close.w / 2 - 2;
        smallOrb(ctx, cx, cy, r);
        goldRing(ctx, cx, cy, r, 1.4);
        ctx.strokeStyle = '#fff6dc';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 4.5, cy - 4.5);
        ctx.lineTo(cx + 4.5, cy + 4.5);
        ctx.moveTo(cx + 4.5, cy - 4.5);
        ctx.lineTo(cx - 4.5, cy + 4.5);
        ctx.stroke();
        this.friends(v, b, t, true);
        ctx.restore();
    }

    /**
     * The friends panel: how many friends are online, a line per friend (online first: their face, name and where
     * they are), or a word on adding some while there are none, and the buttons along the foot (the list, adding
     * someone, and requests, with a badge for those waiting).
     */
    private friends(v: LobbyView, b: Box, t: number, bare = false): void {
        const ctx = this.ctx;
        if (!bare) lobbyPanel(ctx, b, 9, t, 2.5);
        ctx.textAlign = 'left';
        ctx.font = `6px ${ARCADE}`;
        ctx.fillStyle = '#cbbcf5';
        ctx.fillText(`ONLINE ${v.friendsOnline}/${v.friendsTotal}`, b.x + 10, b.y + 12);
        toggle(ctx, b.x + b.w - 30, b.y + 5.5, 19, 9.5, v.friendsOnline > 0);
        const rows = friendRows(b, v.friends.length);
        rows.forEach((r, i) => {
            const f = v.friends[i];
            const cy = r.y + r.h / 2;
            drawMedal(ctx, fairyById(f.avatar), r.x + 12, cy, 9.5, t);
            ctx.textAlign = 'left';
            ctx.font = `800 8px ${SANS}`;
            ctx.fillStyle = '#ffffff';
            ctx.fillText(f.name, r.x + 27, cy - 1, r.w - 30);
            ctx.fillStyle = f.statusColor;
            ctx.beginPath();
            ctx.arc(r.x + 29.5, cy + 6.5, 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.font = `700 6.5px ${SANS}`;
            ctx.fillText(f.status, r.x + 34, cy + 9, r.w - 36);
            ctx.fillStyle = 'rgba(214,204,250,0.12)';
            ctx.fillRect(r.x, r.y + r.h - 0.6, r.w, 0.6);
        });
        if (!v.friends.length) {
            const ny = b.y + b.h * 0.42;
            ctx.textAlign = 'center';
            ctx.font = `5.5px ${ARCADE}`;
            ctx.fillStyle = '#ffe27a';
            ctx.fillText(v.online ? 'NO FRIENDS YET' : 'FRIENDS ARE OFFLINE', b.x + b.w / 2, ny);
            ctx.font = `700 7.5px ${SANS}`;
            ctx.fillStyle = 'rgba(214,204,250,0.85)';
            (v.online
                ? ['Add them by name or ID', 'with the button below.']
                : ['They need the game server.', 'Connect to see them.']
            ).forEach((l, i) => ctx.fillText(l, b.x + b.w / 2, ny + 11 + i * 10, b.w - 10));
        }
        // The buttons along the foot: the list, add, requests.
        const by = b.y + b.h - 16;
        ctx.fillStyle = 'rgba(214,204,250,0.12)';
        ctx.fillRect(b.x + 6, by - 10, b.w - 12, 0.6);
        friendButtons(b).forEach((bb, i) => {
            const x = bb.x + bb.w / 2;
            smallOrb(ctx, x, by, 8);
            this.person(x, by + 0.5, i, '#f4ecff');
            if (i === 2 && v.requests > 0) {
                ctx.fillStyle = '#e8304a';
                ctx.beginPath();
                ctx.arc(x + 7, by - 7, 4.2, 0, Math.PI * 2);
                ctx.fill();
                ctx.textAlign = 'center';
                ctx.font = `900 5.5px ${SANS}`;
                ctx.fillStyle = '#ffffff';
                ctx.fillText(v.requests > 9 ? '9+' : String(v.requests), x + 7, by - 5);
            }
        });
    }

    /** A small person icon for the friends panel's buttons: with a friend, with a plus, or with a letter. */
    private person(x: number, y: number, kind: number, ink = 'rgba(214,204,250,0.6)'): void {
        const ctx = this.ctx;
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(x, y - 3, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(x, y + 4, 4.2, 3, 0, Math.PI, 0);
        ctx.fill();
        if (kind === 0) {
            ctx.beginPath();
            ctx.arc(x - 5, y - 1.5, 2, 0, Math.PI * 2);
            ctx.fill();
        } else if (kind === 1) {
            ctx.fillRect(x + 4, y - 4.5, 4, 1.2);
            ctx.fillRect(x + 5.4, y - 6, 1.2, 4);
        } else {
            ctx.strokeStyle = ink;
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 3.5, y - 6, 5, 3.5);
        }
    }

    /** A quick icon in the top bar: a small gold-ringed badge with its picture. */
    private quickIcon(b: Box, i: number, t: number): void {
        const ctx = this.ctx;
        const q = LOBBY_QUICK[i];
        const r = Math.min(b.w, b.h) / 2 - 1,
            cx = b.x + b.w / 2,
            cy = b.y + b.h / 2;
        drawBadge(ctx, q.color, cx, cy, r, false, t);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(r / 12, r / 12);
        ctx.strokeStyle = '#fff6dc';
        ctx.fillStyle = '#fff6dc';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (q.id === 'ranking') {
            // A podium.
            ctx.globalAlpha = 0.35;
            ctx.fillRect(-7, -1, 4.5, 6);
            ctx.fillRect(-2.2, -5, 4.4, 10);
            ctx.fillRect(2.6, 1, 4.5, 4);
            ctx.globalAlpha = 1;
            ctx.strokeRect(-7, -1, 4.5, 6);
            ctx.strokeRect(-2.2, -5, 4.4, 10);
            ctx.strokeRect(2.6, 1, 4.5, 4);
        } else if (q.id === 'friends') {
            // Two friends, side by side.
            ctx.globalAlpha = 0.55;
            ctx.beginPath();
            ctx.arc(-3.6, -3, 2.6, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(-3.6, 4.5, 4.4, 3.4, 0, Math.PI, 0);
            ctx.fill();
            ctx.globalAlpha = 1;
            ctx.beginPath();
            ctx.arc(3.2, -2.2, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(3.2, 6, 5, 3.8, 0, Math.PI, 0);
            ctx.fill();
        } else {
            ctx.textAlign = 'center';
            ctx.font = `11px ${ARCADE}`;
            ctx.fillText('?', 0, 4);
        }
        ctx.restore();
    }

    /**
     * The mode picker, over the dimmed lobby: CHOOSE A MODE in winged gold, and the modes as cards, each its stage
     * as a picture drifting slowly inside, its emblem on a badge and its name under it; the card with the cursor
     * lifted in a glowing gold edge, one that can't be played greyed with its reason; a close button.
     */
    private modePicker(
        v: LobbyView,
        lay: LobbyLayout,
        t: number,
        stage: StagePainter,
        W: number,
        H: number,
        bleed: number,
        tall: boolean,
    ): void {
        const ctx = this.ctx;
        const x0 = -bleed - 4,
            w0 = W + 2 * bleed + 8;
        ctx.fillStyle = 'rgba(8,4,22,0.84)';
        ctx.fillRect(x0, 0, w0, H);
        // A soft violet light behind the cards.
        const c = lay.tiles[1],
            o = lay.tiles[3];
        const mx = (c.x + o.x + o.w) / 2,
            my = (c.y + c.y + c.h) / 2;
        const glow = ctx.createRadialGradient(mx, my, 0, mx, my, W * 0.6);
        glow.addColorStop(0, 'rgba(120,70,220,0.22)');
        glow.addColorStop(1, 'rgba(120,70,220,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x0, 0, w0, H);
        featherTitle(ctx, 'CHOOSE A MODE', W / 2, tall ? 50 : 40, tall ? 13 : 16, 1, W - 24);
        // The card with the cursor is drawn last, on top.
        const order = v.modes.map((_, i) => i).filter(i => i !== v.pick);
        order.push(v.pick);
        for (const i of order) this.modeCard(v, i, lay.tiles[i], i === v.pick, t, stage);
        // The close button.
        const cb = lay.close;
        ctx.fillStyle = 'rgba(20,12,48,0.9)';
        slanted(cb.x, cb.y, cb.w, cb.h, 4)(ctx);
        ctx.fill();
        ctx.strokeStyle = 'rgba(201,162,74,0.8)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.strokeStyle = '#fff3c9';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        const k = cb.w * 0.2;
        ctx.beginPath();
        ctx.moveTo(cb.x + cb.w / 2 - k, cb.y + cb.h / 2 - k);
        ctx.lineTo(cb.x + cb.w / 2 + k, cb.y + cb.h / 2 + k);
        ctx.moveTo(cb.x + cb.w / 2 + k, cb.y + cb.h / 2 - k);
        ctx.lineTo(cb.x + cb.w / 2 - k, cb.y + cb.h / 2 + k);
        ctx.stroke();
        keyHints(
            ctx,
            [
                [['◀', '▶', '▲', '▼'], 'CHOOSE'],
                [['ENTER'], 'PLAY'],
                [['ESC'], 'CLOSE'],
            ],
            W / 2,
            v.touch
                ? [
                      [['TAP'], 'A MODE TO PLAY'],
                      [['✕'], 'CLOSE'],
                  ]
                : null,
            { maxW: W - 20 },
        );
    }

    /**
     * One mode's card: its stage as a picture in its top (all of it behind Story Mode's slim plate), fading into
     * violet glass, a hairline of gold round it; the emblem on a badge where picture meets glass, the name and its
     * line under it. The card with the cursor stands a little proud, glowing, with a ring in the mode's colour and
     * light running round its edge.
     */
    private modeCard(v: LobbyView, i: number, b: Box, on: boolean, t: number, stage: StagePainter): void {
        const ctx = this.ctx;
        const m = v.modes[i];
        const strip = i === 0,
            big = i === 1 || i === 3;
        const x = b.x,
            y = b.y - (on ? 3 : 0),
            w = b.w,
            h = b.h;
        const r = strip ? 7 : 9;
        /** Trace the card, `k` in from its edge. */
        const card = (k = 0) => roundRect(ctx, x + k, y + k, w - 2 * k, h - 2 * k, Math.max(1, r - k));
        if (on) {
            // A soft glow round it: widening strokes, fading out.
            const pulse = 1 + 0.15 * Math.sin(t * 4);
            ctx.save();
            ctx.strokeStyle = m.off ? '#9a9a9a' : '#ffbf55';
            for (let k = 4; k >= 1; k--) {
                ctx.globalAlpha = 0.06 * pulse;
                ctx.lineWidth = k * 4 * pulse;
                card();
                ctx.stroke();
            }
            ctx.restore();
        }
        // The glass, and the picture in it.
        const base = ctx.createLinearGradient(0, y, 0, y + h);
        base.addColorStop(0, '#2a1458');
        base.addColorStop(1, '#130828');
        ctx.fillStyle = base;
        card();
        ctx.fill();
        const imgH = strip ? h : Math.round(h * (big ? 0.6 : 0.56));
        ctx.save();
        card();
        ctx.clip();
        stage(MODE_MAPS[i], x, y, w, imgH);
        if (strip) {
            const fade = ctx.createLinearGradient(x, 0, x + w, 0);
            fade.addColorStop(0, 'rgba(19,8,40,0.95)');
            fade.addColorStop(0.45, 'rgba(19,8,40,0.7)');
            fade.addColorStop(1, 'rgba(19,8,40,0.35)');
            ctx.fillStyle = fade;
            ctx.fillRect(x, y, w, h);
        } else {
            const fade = ctx.createLinearGradient(0, y, 0, y + imgH);
            fade.addColorStop(0, on ? 'rgba(19,8,40,0)' : 'rgba(19,8,40,0.25)');
            fade.addColorStop(0.55, on ? 'rgba(19,8,40,0.1)' : 'rgba(19,8,40,0.35)');
            fade.addColorStop(1, 'rgba(19,8,40,1)');
            ctx.fillStyle = fade;
            ctx.fillRect(x, y, w, imgH + 1);
        }
        gloss(ctx, () => card(), x, y, w, h);
        ctx.restore();
        // A lilac hairline inside, then the gold edge (and, with the cursor, a ring in the mode's colour).
        ctx.strokeStyle = 'rgba(214,190,255,0.2)';
        ctx.lineWidth = 0.5;
        card(2.2);
        ctx.stroke();
        if (on && !m.off) {
            ctx.strokeStyle = hexA(m.color, 0.85);
            ctx.lineWidth = 1;
            card(3.2);
            ctx.stroke();
        }
        goldEdge(ctx, () => card(), y, y + h, undefined, on ? 1.5 : 0.9);
        if (on) shine(ctx, () => card(), x, y, w, h, t, i, 6);
        // The emblem on its badge, the name and its line.
        if (strip) {
            const er = h * 0.34,
                ex = x + 10 + er,
                ey = y + h / 2;
            drawBadge(ctx, m.color, ex, ey, er, on, t);
            drawEmblem(ctx, m.action, ex, ey, er / 34, t, on);
            const tx = ex + er + 9;
            arcadeText(
                ctx,
                m.label,
                tx,
                ey - 1,
                9,
                on ? ['#ffffff', '#fff3a0', '#ffb43c'] : ['#ffffff', '#efe6ff', '#cbbcf5'],
                'left',
            );
            ctx.textAlign = 'left';
            ctx.font = `700 6px ${SANS}`;
            ctx.fillStyle = 'rgba(220,206,255,0.8)';
            ctx.fillText(m.sub, tx, ey + 9, w * 0.5);
        } else {
            const er = big ? 16 : 12.5,
                ex = x + w / 2,
                ey = y + imgH - er * 0.15;
            drawBadge(ctx, m.color, ex, ey, er, on, t);
            drawEmblem(ctx, m.action, ex, ey, er / 34, t, on);
            const ny = ey + er + (big ? 14 : 11);
            arcadeText(
                ctx,
                m.label,
                ex,
                ny,
                big ? 10.5 : 7.5,
                on ? ['#ffffff', '#fff3a0', '#ffb43c'] : ['#ffffff', '#efe6ff', '#cbbcf5'],
                'center',
                w - 12,
            );
            // A fine gold rule, then the line.
            const rw = w * 0.36;
            const rule = ctx.createLinearGradient(ex - rw / 2, 0, ex + rw / 2, 0);
            rule.addColorStop(0, 'rgba(255,214,120,0)');
            rule.addColorStop(0.5, 'rgba(255,214,120,0.75)');
            rule.addColorStop(1, 'rgba(255,214,120,0)');
            ctx.fillStyle = rule;
            ctx.fillRect(ex - rw / 2, ny + 4, rw, 0.6);
            ctx.textAlign = 'center';
            ctx.font = `700 ${big ? 6.5 : 5.5}px ${SANS}`;
            ctx.fillStyle = 'rgba(226,214,255,0.82)';
            ctx.fillText(m.sub, ex, ny + (big ? 13 : 11), w - 12);
        }
        if (m.off) {
            // Greyed: every colour on the card taken out by a blend over it alone, darkened, and the reason on a
            // pink plate.
            ctx.save();
            ctx.globalCompositeOperation = 'saturation';
            ctx.fillStyle = '#808080';
            card(-1);
            ctx.fill();
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = 'rgba(10,6,24,0.35)';
            card(-1);
            ctx.fill();
            ctx.restore();
            const word = m.ribbon === 'Coming soon' ? 'COMING SOON' : 'OFF';
            ctx.save();
            ctx.font = `${strip || big ? 6 : 5}px ${ARCADE}`;
            const pw = ctx.measureText(word).width + 14,
                ph = 11;
            const px = strip ? x + w - pw - 10 : x + w / 2 - pw / 2,
                py = strip ? y + h / 2 - ph / 2 : y + 10;
            ctx.fillStyle = '#ff5a8a';
            slanted(px, py, pw, ph, 3)(ctx);
            ctx.fill();
            ctx.textAlign = 'center';
            ctx.fillStyle = '#fff';
            ctx.fillText(word, px + pw / 2, py + 8, pw - 6);
            ctx.restore();
        }
    }

    /**
     * The trophy road, over everything, on the painted castle night: a beam of light runs up the middle with a card
     * at each stage (its island, STAGE n on a pointed plate, its name and the trophies it needs; framed in glowing gold once open, dim and padlocked until then) and a gold milestone bar
     * halfway between each two; the player's avatar and trophies on a plate at their place on it. The winged heading
     * on top (the page's Back tab beside it, as on the other screens), the trophies at the top right, a scroll bar down the right and OK at the foot.
     * It scrolls (`v.roadScroll`, design units up from its start): drag, the wheel or ▲ ▼; OK, Back or Esc closes it.
     */
    private trophyRoad(
        v: LobbyView,
        lay: LobbyLayout,
        t: number,
        stage: StagePainter,
        W: number,
        H: number,
        bleed: number,
        tall: boolean,
    ): void {
        const ctx = this.ctx;
        const g = roadGeometry(tall ? 'tall' : 'wide', H);
        const x0 = -bleed - 4,
            w = W + 2 * bleed + 8;
        const cx = W / 2;
        /** Where a point `u` units up the road is on screen. */
        const Y = (u: number) => g.anchor - (u - v.roadScroll);
        // The castle night behind it all, and flowers in the corners.
        drawNight(ctx, t, x0, w, H, {
            planet: { x: W + bleed - (tall ? 50 : 80), y: tall ? 70 : 56, r: tall ? 34 : 46 },
            horizon: H * (tall ? 0.86 : 0.8),
        });
        ctx.fillStyle = 'rgba(14,6,36,0.35)';
        ctx.fillRect(x0, 0, w, H);
        drawFlowers(ctx, -bleed + 12, H - 12, tall ? 0.8 : 1, t, 0);
        drawFlowers(ctx, W + bleed - 12, H - 12, tall ? 0.8 : 1, t, 3);
        drawFlowers(ctx, -bleed + 10, 12, tall ? 0.6 : 0.8, t, 5);
        // The beam of light up the middle.
        const beam = ctx.createLinearGradient(cx - 14, 0, cx + 14, 0);
        beam.addColorStop(0, 'rgba(200,120,255,0)');
        beam.addColorStop(0.5, 'rgba(255,190,250,0.5)');
        beam.addColorStop(1, 'rgba(200,120,255,0)');
        ctx.fillStyle = beam;
        ctx.fillRect(cx - 14, 0, 28, H);
        ctx.fillStyle = 'rgba(255,240,255,0.75)';
        ctx.fillRect(cx - 0.6, 0, 1.2, H);
        const best = v.best;
        const cw = tall ? Math.min(W - 56, 236) : 270;
        // A milestone halfway between each two stages, then the stages' cards.
        for (let k = 0; k < STAGES.length - 1; k++) {
            const y = Y((k + 0.5) * g.step);
            if (y < -30 || y > H + 30) continue;
            const n = Math.round((STAGES[k].trophies + STAGES[k + 1].trophies) / 20) * 10;
            this.roadMilestone(n, best >= n, cx, y, cw * 0.78, t, k);
        }
        STAGES.forEach((st, k) => {
            const y = Y(k * g.step);
            if (y < -ROAD_CARD_H || y > H + ROAD_CARD_H) return;
            this.roadCard(st.mapId, k, st.trophies, best >= st.trophies, cx, y, cw, t, stage);
        });
        // The player at their trophies: the avatar in a gold ring and a slanted plate beside it.
        // On a stage's card it stands just above the card instead, clear of the island.
        let my = Y(roadAt(v.trophies));
        for (let k = 0; k < STAGES.length; k++) {
            const cy = Y(k * g.step);
            if (Math.abs(my - cy) < ROAD_CARD_H / 2 + 14) my = cy - ROAD_CARD_H / 2 - 18;
        }
        if (my > -20 && my < H + 20) {
            const r = tall ? 14 : 16;
            const bob = Math.sin(t * 3) * 1.5;
            const ay = my + bob;
            const tag = `YOU ${v.trophies}`;
            ctx.font = `8px ${ARCADE}`;
            const tw = ctx.measureText(tag).width + 26;
            const tx = cx + r - 2,
                th = 17;
            const plate = slanted(tx, ay - th / 2, tw, th, 5);
            const pg = ctx.createLinearGradient(0, ay - th / 2, 0, ay + th / 2);
            pg.addColorStop(0, '#3a1878');
            pg.addColorStop(1, '#1a0840');
            ctx.fillStyle = pg;
            plate(ctx);
            ctx.fill();
            goldEdge(ctx, () => plate(ctx), ay - th / 2, ay + th / 2, undefined, 1);
            ctx.textAlign = 'left';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(tag, tx + 10, ay + 3);
            drawTrophy(ctx, tx + tw - 11, ay, 4.5);
            this.framedAvatar(v.fairy, v.frame, cx - 4, ay, r, t);
        }
        // The heading, its gold rule with a gem, and the trophies at the top right.
        const hh = tall ? 40 : 34;
        const hg = ctx.createLinearGradient(0, 0, 0, hh + 14);
        hg.addColorStop(0, 'rgba(12,4,32,0.98)');
        hg.addColorStop(0.7, 'rgba(12,4,32,0.94)');
        hg.addColorStop(1, 'rgba(12,4,32,0)');
        ctx.fillStyle = hg;
        ctx.fillRect(x0, 0, w, hh + 14);
        ornateTitle(ctx, 'TROPHY ROAD', W, t, tall);
        const ry = hh - 4;
        const rule = ctx.createLinearGradient(cx - W * 0.35, 0, cx + W * 0.35, 0);
        rule.addColorStop(0, 'rgba(255,190,90,0)');
        rule.addColorStop(0.5, 'rgba(255,214,120,0.95)');
        rule.addColorStop(1, 'rgba(255,190,90,0)');
        ctx.fillStyle = rule;
        ctx.fillRect(cx - W * 0.35, ry - 0.6, W * 0.7, 1.2);
        this.roadGem(cx, ry, 4, t);
        const label = String(v.trophies);
        ctx.font = `${tall ? 9 : 10}px ${ARCADE}`;
        const lw = ctx.measureText(label).width;
        const pw = lw + 34,
            ph = tall ? 22 : 24,
            px = W + bleed - pw - (tall ? 8 : 10),
            py = tall ? 10 : 7;
        const cap = () => roundRect(ctx, px, py, pw, ph, ph / 2);
        ctx.fillStyle = 'rgba(20,6,46,0.92)';
        cap();
        ctx.fill();
        goldEdge(ctx, cap, py, py + ph, undefined, 1.1);
        drawTrophy(ctx, px + 13, py + ph / 2, 6);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(label, px + 23, py + ph / 2 + 4);
        // The scroll bar down the right: a dark track in a lilac edge, arrows at its ends, a gold thumb.
        const sb = lay.roadBar,
            sx = sb.x + sb.w / 2,
            st0 = sb.y,
            st1 = sb.y + sb.h,
            sw = sb.w;
        ctx.fillStyle = 'rgba(14,6,36,0.8)';
        roundRect(ctx, sx - sw / 2, st0, sw, st1 - st0, sw / 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(200,150,255,0.6)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.fillStyle = '#f0c8ff';
        for (const [ay, d] of [
            [st0 + 6, -1],
            [st1 - 6, 1],
        ] as const) {
            ctx.beginPath();
            ctx.moveTo(sx - 2.5, ay - d * 1.5);
            ctx.lineTo(sx + 2.5, ay - d * 1.5);
            ctx.lineTo(sx, ay + d * 2);
            ctx.closePath();
            ctx.fill();
        }
        const th = roadThumb(sb, 1);
        const k = g.max > 0 ? v.roadScroll / g.max : 0;
        const ty = th.track1 - th.thumb - (th.span - th.thumb) * k;
        const tg = ctx.createLinearGradient(sx - 3, 0, sx + 3, 0);
        tg.addColorStop(0, '#fff3b0');
        tg.addColorStop(0.5, '#ffd23e');
        tg.addColorStop(1, '#c87010');
        ctx.fillStyle = tg;
        roundRect(ctx, sx - 2.5, ty, 5, th.thumb, 2.5);
        ctx.fill();
        // OK at the foot, over a fade, with the scroll hint beside it.
        const fade = ctx.createLinearGradient(0, H - 60, 0, H);
        fade.addColorStop(0, 'rgba(10,4,28,0)');
        fade.addColorStop(1, 'rgba(10,4,28,0.9)');
        ctx.fillStyle = fade;
        ctx.fillRect(x0, H - 60, w, 60);
        // OK in Profile's gold tab capsule, with just its label.
        const ok = lay.roadOk;
        capsuleTab(ctx, ok.x, ok.y, ok.w, ok.h, true, t);
        const size = ok.h * 0.45;
        ctx.font = `900 ${size}px ${SANS}`;
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.lineWidth = size * 0.13;
        ctx.strokeStyle = 'rgba(255,248,214,0.85)';
        ctx.strokeText('OK', ok.x + ok.w / 2, ok.y + ok.h / 2 + size * 0.36);
        ctx.fillStyle = '#2a0f04';
        ctx.fillText('OK', ok.x + ok.w / 2, ok.y + ok.h / 2 + size * 0.36);
        if (!v.touch)
            keyHints(
                ctx,
                [
                    [['▲', '▼'], 'SCROLL'],
                    [['ESC'], 'CLOSE'],
                ],
                -bleed + 12,
                null,
                { align: 'left' },
            );
    }

    /** A small violet gem in a gold diamond on the trophy road (centred on x, y, `r` across), glinting now and then. */
    private roadGem(x: number, y: number, r: number, t: number): void {
        const ctx = this.ctx;
        const d = (k: number) => {
            ctx.beginPath();
            ctx.moveTo(x, y - k * 1.3);
            ctx.lineTo(x + k * 1.5, y);
            ctx.lineTo(x, y + k * 1.3);
            ctx.lineTo(x - k * 1.5, y);
            ctx.closePath();
        };
        goldEdge(ctx, () => d(r), y - r * 1.3, y + r * 1.3, undefined, 1);
        const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, 0.3, x, y, r);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.45, '#f0c8ff');
        g.addColorStop(1, '#a050e0');
        ctx.fillStyle = g;
        d(r * 0.8);
        ctx.fill();
        const k = Math.max(0, Math.sin(t * 1.6));
        if (k > 0.5) {
            ctx.fillStyle = `rgba(255,255,255,${(k - 0.5) * 1.6})`;
            sparkle(ctx, x, y, r * 2.2);
        }
    }

    /**
     * A milestone on the trophy road, centred on (cx, y), `w` wide: a slanted gold bar (dim until reached) with a trophy
     * at each end and the trophies on a dark plate in its middle.
     */
    private roadMilestone(n: number, got: boolean, cx: number, y: number, w: number, t: number, k: number): void {
        const ctx = this.ctx;
        const h = 24,
            x = cx - w / 2,
            top = y - h / 2;
        const bar = slanted(x, top, w, h, 10);
        ctx.save();
        if (got) {
            ctx.shadowColor = 'rgba(255,190,70,0.7)';
            ctx.shadowBlur = 10;
        }
        const g = ctx.createLinearGradient(0, top, 0, top + h);
        g.addColorStop(0, got ? '#fff3b0' : '#6a5a9a');
        g.addColorStop(0.5, got ? '#ffd23e' : '#4a3a7a');
        g.addColorStop(1, got ? '#e89010' : '#2a2050');
        ctx.fillStyle = g;
        bar(ctx);
        ctx.fill();
        ctx.restore();
        if (got) {
            gloss(ctx, () => bar(ctx), x, top, w, h);
            shine(ctx, () => bar(ctx), x, top, w, h, t, k * 0.9, 6);
        }
        goldEdge(ctx, () => bar(ctx), top, top + h, got ? ['#fffbe0', '#ffd45c', '#b8640c'] : undefined, 1);
        // The dark plate in the middle with the number.
        const pw = w * 0.42,
            ph = h - 4;
        const plate = slanted(cx - pw / 2, top + 2, pw, ph, 8);
        const pg = ctx.createLinearGradient(0, top, 0, top + h);
        pg.addColorStop(0, '#2a1060');
        pg.addColorStop(1, '#12062e');
        ctx.fillStyle = pg;
        plate(ctx);
        ctx.fill();
        ctx.strokeStyle = got ? 'rgba(255,240,190,0.9)' : 'rgba(200,170,255,0.5)';
        ctx.lineWidth = 0.8;
        plate(ctx);
        ctx.stroke();
        arcadeText(
            ctx,
            String(n),
            cx,
            y + 5,
            13,
            got ? ['#ffffff', '#fff6d0', '#ffe08a'] : ['#e9e2ff', '#cbbcf5', '#9a88c8'],
            'center',
        );
        const tx = (cx - pw / 2 + x + 10) / 2;
        drawTrophy(ctx, tx, y, 7.5);
        drawTrophy(ctx, 2 * cx - tx, y, 7.5);
    }

    /**
     * One stage's card on the trophy road, centred on (cx, y), `w` wide: a rounded card in a glowing gold frame (dim
     * until open), STAGE n on a pointed plate at its top, the stage's floating island, and its name with the trophies
     * it needs; a padlock over the island until it's open.
     */
    private roadCard(
        map: string,
        k: number,
        need: number,
        open: boolean,
        cx: number,
        y: number,
        w: number,
        t: number,
        stage: StagePainter,
    ): void {
        const ctx = this.ctx;
        const h = ROAD_CARD_H;
        const x = cx - w / 2,
            top = y - h / 2;
        const card = () => roundRect(ctx, x, top, w, h, 16);
        ctx.save();
        ctx.shadowColor = open ? 'rgba(255,120,240,0.75)' : 'rgba(120,80,200,0.4)';
        ctx.shadowBlur = open ? 18 : 8;
        const bg = ctx.createLinearGradient(0, top, 0, top + h);
        bg.addColorStop(0, open ? 'rgba(40,14,86,0.95)' : 'rgba(24,14,52,0.95)');
        bg.addColorStop(1, open ? 'rgba(16,4,40,0.95)' : 'rgba(12,8,30,0.95)');
        ctx.fillStyle = bg;
        card();
        ctx.fill();
        ctx.restore();
        if (open) {
            // A pink glow just inside the gold.
            ctx.save();
            card();
            ctx.clip();
            ctx.strokeStyle = 'rgba(255,120,240,0.45)';
            ctx.lineWidth = 6;
            card();
            ctx.stroke();
            ctx.restore();
        }
        goldEdge(ctx, card, top, top + h, open ? undefined : ['#8a78b8', '#6a5a9a', '#3a2a6a'], open ? 2 : 1.2);
        if (open) shine(ctx, card, x, top, w, h, t, k * 1.3, 8);
        // Sparkles in its upper corners.
        if (open) {
            ctx.fillStyle = '#ffe7a0';
            sparkle(ctx, x + 26, top + 26, 4 + Math.abs(Math.sin(t * 2 + k)) * 2);
            sparkle(ctx, x + w - 26, top + 26, 4 + Math.abs(Math.cos(t * 2 + k)) * 2);
            ctx.fillStyle = 'rgba(255,231,160,0.6)';
            sparkle(ctx, x + 16, top + 44, 1.8);
            sparkle(ctx, x + w - 16, top + 44, 1.8);
        }
        // The island in the middle of the card, its own scenery on its top.
        const theme = mapById(map);
        const isle = { x: cx, y: top + 66, r: Math.min(56, w * 0.22) };
        if (theme) {
            ctx.save();
            card();
            ctx.clip();
            if (!open) ctx.globalAlpha = 0.45;
            this.island(map, theme, isle, t + k * 1.7, stage);
            ctx.restore();
        }
        if (!open) drawPadlock(ctx, cx, top + 72, 22);
        // STAGE n on a pointed plate across the top edge.
        const sw = 84,
            sh = 17,
            sy = top - 1;
        const tag = () => pointed(ctx, cx - sw / 2, sy, sw, sh, 8);
        ctx.fillStyle = open ? '#24104e' : '#181030';
        tag();
        ctx.fill();
        goldEdge(ctx, tag, sy, sy + sh, open ? undefined : ['#8a78b8', '#6a5a9a', '#3a2a6a'], 1);
        ctx.textAlign = 'center';
        ctx.font = `7.5px ${ARCADE}`;
        ctx.fillStyle = open ? '#ffffff' : '#b8a8e0';
        ctx.fillText(`STAGE ${k + 1}`, cx, sy + 12);
        ctx.fillStyle = open ? '#ffd45c' : '#8a78b8';
        sparkle(ctx, cx - sw / 2 + 12, sy + sh / 2, 2.2);
        sparkle(ctx, cx + sw / 2 - 12, sy + sh / 2, 2.2);
        // The name, and the trophies it needs.
        const by = top + h - 40,
            bw = w * 0.74;
        const name = (mapById(map)?.name ?? map).toUpperCase();
        arcadeText(
            ctx,
            name,
            cx,
            by + 15,
            13,
            open ? ['#ffffff', '#fff6e0', '#f0d8ff'] : ['#cbbcf5', '#9a88c8', '#6a5a9a'],
            'center',
            bw - 60,
        );
        ctx.font = `7px ${ARCADE}`;
        ctx.fillStyle = open ? '#ffffff' : '#b8a8e0';
        const label = need ? String(need) : 'START';
        const lw = ctx.measureText(label).width;
        ctx.textAlign = 'center';
        ctx.fillText(label, cx + (need ? 6 : 0), by + 27);
        if (need) drawTrophy(ctx, cx - lw / 2 - 2, by + 24.5, 4.5);
    }

    /**
     * The player's plate in the top-left corner, kept light and fine: a slim glass plate in a hairline of gold,
     * rounded behind the avatar and drawn to a point at its far end with a small gold gem; the avatar in a double
     * gold ring with a gem under it; the name in white over a gold rule that fades away, and the stage reached and
     * the wins in small capitals under it. At the top right the counters (stages open, trophies) and the server's
     * light.
     */
    private header(v: LobbyView, b: Box, t: number, W: number, bleed: number, tall: boolean): void {
        const ctx = this.ctx;
        const r = tall ? 13 : 15;
        const ax = b.x + r + 5,
            ay = b.y + b.h / 2;
        // The plate: from the avatar's middle to a point at its far end.
        const ph = tall ? 26 : 30,
            px = ax,
            py = ay - ph / 2,
            tipX = b.x + b.w - 2,
            point = ph / 2;
        /** Trace the plate: square behind the avatar, its far end drawn to a point. */
        const plate = (inset = 0) => {
            ctx.beginPath();
            ctx.moveTo(px, py + inset);
            ctx.lineTo(tipX - point - inset * 0.4, py + inset);
            ctx.lineTo(tipX - inset * 1.4, ay);
            ctx.lineTo(tipX - point - inset * 0.4, py + ph - inset);
            ctx.lineTo(px, py + ph - inset);
            ctx.closePath();
        };
        const g = ctx.createLinearGradient(px, 0, tipX, 0);
        g.addColorStop(0, 'rgba(38,16,78,0.92)');
        g.addColorStop(0.7, 'rgba(28,10,60,0.86)');
        g.addColorStop(1, 'rgba(28,10,60,0.6)');
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = g;
        plate();
        ctx.fill();
        ctx.restore();
        gloss(ctx, () => plate(), px, py, tipX - px, ph);
        goldEdge(ctx, () => plate(), py, py + ph, undefined, 0.9);
        // A fine inner rule, a lilac hairline just inside the gold.
        ctx.strokeStyle = 'rgba(214,190,255,0.22)';
        ctx.lineWidth = 0.5;
        plate(2.2);
        ctx.stroke();
        shine(ctx, () => plate(), px, py, tipX - px, ph, t, 0, 7);
        // The gem at the point.
        this.headerGem(tipX - 1, ay, 2.6, t);
        // The avatar in a double gold ring, a small gem under it.
        ctx.fillStyle = 'rgba(14,6,32,0.95)';
        ctx.beginPath();
        ctx.arc(ax, ay, r + 4, 0, Math.PI * 2);
        ctx.fill();
        this.framedAvatar(v.fairy, v.frame, ax, ay, r, t);
        ctx.strokeStyle = goldGradient(ctx, ay - r - 3, ay + r + 3);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(ax, ay, r + 1.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.arc(ax, ay, r + 3.6, 0, Math.PI * 2);
        ctx.stroke();
        this.headerGem(ax, ay + r + 3.6, 2.2, t + 1.3);
        // The name, a gold rule fading out under it, and the stage and wins in small capitals.
        const tx = ax + r + 9,
            room = tipX - point - tx - 4;
        ctx.textAlign = 'left';
        ctx.font = `700 ${tall ? 10 : 12}px ${SANS}`;
        ctx.fillStyle = 'rgba(10,2,24,0.6)';
        ctx.fillText(v.name, tx + 0.5, ay - 2.5, room);
        ctx.fillStyle = '#fbf6ff';
        ctx.fillText(v.name, tx, ay - 3, room);
        const rule = ctx.createLinearGradient(tx, 0, tx + room, 0);
        rule.addColorStop(0, 'rgba(255,214,120,0.85)');
        rule.addColorStop(0.6, 'rgba(255,214,120,0.3)');
        rule.addColorStop(1, 'rgba(255,214,120,0)');
        ctx.fillStyle = rule;
        ctx.fillRect(tx, ay + 0.6, room, 0.6);
        const ly = ay + (tall ? 8.5 : 10);
        ctx.font = `700 ${tall ? 6 : 7}px ${SANS}`;
        /** Write a label and its gold number at x, returning where it ends. */
        const pair = (x: number, label: string, n: string) => {
            ctx.fillStyle = 'rgba(214,200,250,0.75)';
            ctx.fillText(label, x, ly);
            const nx = x + ctx.measureText(label).width + 2.5;
            ctx.fillStyle = '#ffd86a';
            ctx.fillText(n, nx, ly);
            return nx + ctx.measureText(n).width;
        };
        const end = pair(tx, 'STAGE', String(v.stages[0]));
        // A small diamond between the two.
        const dx = end + 5;
        ctx.fillStyle = 'rgba(255,214,120,0.7)';
        ctx.beginPath();
        ctx.moveTo(dx, ly - 4.6);
        ctx.lineTo(dx + 1.6, ly - 3);
        ctx.lineTo(dx, ly - 1.4);
        ctx.lineTo(dx - 1.6, ly - 3);
        ctx.closePath();
        ctx.fill();
        pair(dx + 5, 'WINS', String(v.wins));
        this.counters(v, t, W, bleed, tall);
    }

    /** A small cut gold gem at (x, y), `r` across, catching the light now and then. */
    private headerGem(x: number, y: number, r: number, t: number): void {
        const ctx = this.ctx;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x, y - r * 1.3);
        ctx.lineTo(x + r, y);
        ctx.lineTo(x, y + r * 1.3);
        ctx.lineTo(x - r, y);
        ctx.closePath();
        ctx.fillStyle = goldGradient(ctx, y - r * 1.3, y + r * 1.3);
        ctx.fill();
        ctx.strokeStyle = '#2a1206';
        ctx.lineWidth = 0.6;
        ctx.stroke();
        const glint = Math.max(0, Math.sin(t * 1.3)) ** 6;
        if (glint > 0.05) {
            ctx.fillStyle = `rgba(255,252,235,${glint})`;
            sparkle(ctx, x, y - r * 0.2, r * 1.6 * glint + 0.5);
        }
        ctx.restore();
    }

    /**
     * The counters at the top right: on a phone just the server light; in landscape the stages open, the trophies
     * and the server light, on the kit's painted plates once it has loaded.
     */
    private counters(v: LobbyView, t: number, W: number, bleed: number, tall: boolean): void {
        const ctx = this.ctx;
        const right = W + bleed - 8;
        if (tall) {
            // Under the quick buttons, which fill the top beside the plate.
            this.online(v, right - 2, 56);
            return;
        }
        ctx.font = `800 8.5px ${SANS}`;
        const onW = ctx.measureText(v.online ? 'ONLINE' : 'OFFLINE').width + 28;
        let x = right - onW;
        // The server light on a capsule of its own, green while the server's reached; the light breathes.
        const cap = () => roundRect(ctx, x, 6, onW, 19, 9.5);
        const cg = ctx.createLinearGradient(0, 6, 0, 25);
        cg.addColorStop(0, v.online ? '#1c5a34' : '#3a3058');
        cg.addColorStop(1, v.online ? '#0a2a18' : '#1a1430');
        ctx.fillStyle = cg;
        cap();
        ctx.fill();
        gloss(ctx, cap, x, 6, onW, 19);
        goldEdge(ctx, cap, 6, 25, v.online ? ['#c8ffd8', '#5ef08a', '#1e8a48'] : undefined);
        shine(ctx, cap, x, 6, onW, 19, t, 2.2, 6);
        const lx = x + 11;
        if (v.online) {
            ctx.fillStyle = `rgba(120,255,150,${0.3 + 0.2 * Math.sin(t * 3)})`;
            ctx.beginPath();
            ctx.arc(lx, 15.5, 5.5, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.fillStyle = v.online ? '#5ef08a' : '#a99fc8';
        ctx.beginPath();
        ctx.arc(lx, 15.5, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.textAlign = 'left';
        ctx.fillStyle = v.online ? '#b8ffc8' : '#cbbcf5';
        ctx.fillText(v.online ? 'ONLINE' : 'OFFLINE', x + 19, 19);
        const pills: { text: string; icon: (x: number, y: number) => void }[] = [
            { text: String(v.trophies), icon: (px, py) => drawTrophy(ctx, px, py + 0.5, 6.5) },
            {
                text: `${v.stages[0]}/${v.stages[1]}`,
                icon: (px, py) => {
                    ctx.fillStyle = '#5ef08a';
                    sparkle(ctx, px, py, 5);
                },
            },
        ];
        pills.forEach((p, i) => {
            const w = ctx.measureText(p.text).width + 38;
            x -= w + 6;
            this.counterPlate(x, 6, w, 19, t, 1.4 + i * 0.5);
            p.icon(x + 16, 15.5);
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'left';
            ctx.fillText(p.text, x + 26, 19);
        });
    }

    /** A counter's plate: deep violet and glossy, slanted, in a gold edge, a light sweeping over it now and then. */
    private counterPlate(x: number, y: number, w: number, h: number, t: number, phase: number): void {
        const ctx = this.ctx;
        const plate = () => slanted(x, y, w, h, 6)(ctx);
        const g = ctx.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, '#4a2486');
        g.addColorStop(0.55, '#22103f');
        g.addColorStop(1, '#341762');
        ctx.fillStyle = g;
        plate();
        ctx.fill();
        gloss(ctx, plate, x, y, w, h);
        goldEdge(ctx, plate, y, y + h);
        shine(ctx, plate, x, y, w, h, t, phase, 6);
    }

    /**
     * A quick button: a round gold-ringed badge with its picture and (in landscape) its name on a dark plate running
     * out from under it, rounded at the badge and coming to a chevron point at its far end, framed in gold.
     */
    private quickPill(b: Box, i: number, t: number, tall: boolean): void {
        const ctx = this.ctx;
        const q = LOBBY_QUICK[i];
        const r = b.h / 2 + (tall ? 0 : 2),
            cx = b.x + r,
            cy = b.y + b.h / 2;
        if (!tall) {
            const x0 = cx,
                x1 = b.x + b.w,
                y0 = b.y + 1,
                y1 = b.y + b.h - 1,
                tip = 7;
            /** Trace the plate: square under the badge, a chevron at the far end, its corners softened. */
            const plate = () => {
                ctx.beginPath();
                ctx.moveTo(x0, y0);
                ctx.lineTo(x1 - tip - 2, y0);
                ctx.quadraticCurveTo(x1 - tip, y0, x1 - tip + 1, y0 + 1.5);
                ctx.lineTo(x1, cy);
                ctx.lineTo(x1 - tip + 1, y1 - 1.5);
                ctx.quadraticCurveTo(x1 - tip, y1, x1 - tip - 2, y1);
                ctx.lineTo(x0, y1);
                ctx.closePath();
            };
            const g = ctx.createLinearGradient(0, y0, 0, y1);
            g.addColorStop(0, '#4a2486');
            g.addColorStop(0.55, '#22103f');
            g.addColorStop(1, '#341762');
            ctx.fillStyle = g;
            plate();
            ctx.fill();
            gloss(ctx, plate, x0, y0, x1 - x0, y1 - y0);
            goldEdge(ctx, plate, y0, y1);
            shine(ctx, plate, x0, y0, x1 - x0, y1 - y0, t, i * 0.35, 5);
            ctx.textAlign = 'center';
            ctx.font = `800 8px ${SANS}`;
            ctx.fillStyle = '#ffffff';
            ctx.fillText(q.label, (x0 + r + x1 - tip) / 2, cy + 2.6, x1 - tip - x0 - r - 4);
        }
        this.quickIcon({ x: cx - r, y: cy - r, w: r * 2, h: r * 2 }, i, t);
        goldRing(ctx, cx, cy, r - 0.5, 1.8);
    }

    /**
     * The stage plate under the island: a pointed plate in a gold edge saying which stage of how many open is shown
     * and its name, gold arrows either side to look at the others, and a dot for each open stage.
     */
    private stagePlate(v: LobbyView, lay: LobbyLayout, t: number): void {
        const ctx = this.ctx;
        const b = lay.road,
            on = v.focus === 'stage';
        const plate = () => pointed(ctx, b.x, b.y, b.w, b.h, 8);
        ctx.save();
        if (on) {
            ctx.shadowColor = '#ffb43c';
            ctx.shadowBlur = 12 + 4 * Math.sin(t * 5);
        }
        const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
        g.addColorStop(0, '#4a2486');
        g.addColorStop(0.55, '#1c0c38');
        g.addColorStop(1, '#2e1458');
        ctx.fillStyle = g;
        plate();
        ctx.fill();
        ctx.restore();
        gloss(ctx, plate, b.x, b.y, b.w, b.h);
        goldEdge(ctx, plate, b.y, b.y + b.h, on ? ['#ffffff', '#ffe9a0', '#f2b53a'] : undefined);
        // A second, finer gold line just inside the first.
        ctx.strokeStyle = 'rgba(255,214,120,0.45)';
        ctx.lineWidth = 0.6;
        pointed(ctx, b.x + 3, b.y + 3, b.w - 6, b.h - 6, 6.5);
        ctx.stroke();
        shine(ctx, plate, b.x, b.y, b.w, b.h, t, 3, 5);
        ctx.textAlign = 'center';
        ctx.font = `800 8px ${SANS}`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(
            `STAGE ${v.stageNo}/${v.stages[1]}  ·  ${v.mapName.toUpperCase()}`,
            b.x + b.w / 2,
            b.y + b.h / 2 + 2.5,
            b.w - 20,
        );
        for (const [box, dir] of [
            [lay.prev, -1],
            [lay.next, 1],
        ] as const) {
            const k = Math.max(0, Math.sin(t * 4)) * (on ? 1.6 : 0.8) * dir;
            const ax = box.x + box.w / 2 + dir * 5 + k,
                ay = box.y + box.h / 2;
            /** Traces the arrow: a gold triangle pointing out, its corners softened. */
            const arrow = () => {
                ctx.beginPath();
                ctx.moveTo(ax + dir * 2, ay);
                ctx.lineTo(ax - dir * 11, ay - 10);
                ctx.lineTo(ax - dir * 11, ay + 10);
                ctx.closePath();
            };
            ctx.lineJoin = 'round';
            ctx.strokeStyle = '#1a0a10';
            ctx.lineWidth = 3;
            arrow();
            ctx.stroke();
            ctx.fillStyle = goldGradient(ctx, ay - 10, ay + 10);
            arrow();
            ctx.fill();
            // The lit upper face.
            ctx.fillStyle = 'rgba(255,250,220,0.45)';
            ctx.beginPath();
            ctx.moveTo(ax + dir * 2, ay);
            ctx.lineTo(ax - dir * 11, ay - 10);
            ctx.lineTo(ax - dir * 11, ay - 1);
            ctx.closePath();
            ctx.fill();
            shine(ctx, arrow, ax - 12, ay - 10, 15, 20, t, dir < 0 ? 3.6 : 3.8, 5);
        }
        const n = v.stages[0],
            gap = 7;
        for (let i = 0; i < n; i++) {
            const x = b.x + b.w / 2 - ((n - 1) * gap) / 2 + i * gap,
                y = b.y + b.h + 8;
            ctx.beginPath();
            ctx.arc(x, y, 2.1, 0, Math.PI * 2);
            if (i === v.stageAt) {
                ctx.fillStyle = '#ffd45c';
                ctx.fill();
            } else {
                ctx.strokeStyle = 'rgba(239,230,255,0.6)';
                ctx.lineWidth = 0.8;
                ctx.stroke();
            }
        }
    }

    /** World chat's latest lines, in a gold-framed panel at the bottom left; hidden while the chat panel's open. */
    private ticker(v: LobbyView, b: Box, t: number): void {
        if (v.chatOpen) return;
        const ctx = this.ctx;
        lobbyPanel(ctx, b, 8, t, 4);
        const tg = ctx.createLinearGradient(0, b.y + 5, 0, b.y + 16);
        tg.addColorStop(0, '#8fd8ff');
        tg.addColorStop(1, '#3a7ad8');
        ctx.fillStyle = tg;
        roundRect(ctx, b.x + 6, b.y + 6, 38, 11, 5.5);
        ctx.fill();
        ctx.strokeStyle = 'rgba(220,245,255,0.8)';
        ctx.lineWidth = 0.6;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.font = `5.5px ${ARCADE}`;
        ctx.fillStyle = '#0c2350';
        ctx.fillText('WORLD', b.x + 25, b.y + 13.5);
        ctx.textAlign = 'right';
        ctx.fillStyle = `rgba(255,226,122,${0.6 + 0.3 * Math.sin(t * 3)})`;
        ctx.fillText(v.touch ? 'TAP TO CHAT' : 'T TO CHAT', b.x + b.w - 7, b.y + 13.5);
        ctx.fillStyle = 'rgba(255,230,160,0.2)';
        ctx.fillRect(b.x + 6, b.y + 20, b.w - 12, 0.6);
        const lines = v.chat.slice(-2);
        ctx.textAlign = 'left';
        if (!lines.length) {
            ctx.font = `700 8px ${SANS}`;
            ctx.fillStyle = 'rgba(214,204,250,0.8)';
            ctx.fillText(
                v.online ? 'Say hi to everyone online' : 'Chat needs the game server',
                b.x + 8,
                b.y + 34,
                b.w - 16,
            );
            return;
        }
        lines.forEach((l, i) => {
            const y = b.y + 32 + i * 12;
            ctx.font = `800 8.5px ${SANS}`;
            ctx.fillStyle = '#ffe27a';
            const name = `${l.name}:`;
            ctx.fillText(name, b.x + 8, y, 64);
            const nw = Math.min(64, ctx.measureText(name).width) + 3;
            ctx.font = `700 8.5px ${SANS}`;
            ctx.fillStyle = '#ffffff';
            ctx.fillText(l.body, b.x + 8 + nw, y, b.w - 16 - nw);
        });
    }

    /**
     * The bar along the bottom, in two halves either side of PLAY: each a dark plate framed in gold, coming to a point
     * with a star at its outer end and rounded where it meets PLAY. Each half holds two screens, a gold-ringed badge
     * with its emblem and its name, a thin gold line between them, the one with the cursor lit in its colour.
     */
    private bottomBar(v: LobbyView, lay: LobbyLayout, t: number, tall: boolean): void {
        const ctx = this.ctx;
        const b = lay.bar,
            p = lay.play,
            tip = tall ? 9 : 18,
            r = b.h / 2;
        if (tall) this.phoneBar(b, t);
        for (const dir of tall ? [] : [-1, 1]) {
            const outer = dir < 0 ? b.x : b.x + b.w,
                inner = dir < 0 ? p.x + 10 : p.x + p.w - 10;
            /** Trace this half: a point at the outer end, rounded at the inner end, under PLAY's edge. */
            const half = (inset: number) => {
                const y0 = b.y + inset,
                    y1 = b.y + b.h - inset,
                    o = outer - dir * inset,
                    rr = r - inset;
                ctx.beginPath();
                ctx.moveTo(o, b.y + b.h / 2);
                ctx.lineTo(o - dir * tip, y0);
                ctx.lineTo(inner - dir * rr, y0);
                ctx.arc(inner - dir * rr, b.y + b.h / 2, rr, -Math.PI / 2, Math.PI / 2, dir < 0);
                ctx.lineTo(o - dir * tip, y1);
                ctx.closePath();
            };
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.6)';
            ctx.shadowBlur = 10;
            const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
            g.addColorStop(0, '#4a2486');
            g.addColorStop(0.5, '#1c0c38');
            g.addColorStop(1, '#2e1458');
            ctx.fillStyle = g;
            half(0);
            ctx.fill();
            ctx.restore();
            const x0 = Math.min(outer, inner),
                bw = Math.abs(inner - outer) + r;
            gloss(ctx, () => half(0), x0 - (dir > 0 ? r : 0), b.y, bw, b.h);
            goldEdge(ctx, () => half(0), b.y, b.y + b.h, undefined, 2);
            ctx.strokeStyle = 'rgba(255,214,120,0.4)';
            ctx.lineWidth = 0.7;
            half(3.5);
            ctx.stroke();
            shine(ctx, () => half(0), x0 - (dir > 0 ? r : 0), b.y, bw, b.h, t, dir < 0 ? 0 : 0.6, 6);
            // A star at the point.
            ctx.fillStyle = '#fff3c0';
            sparkle(ctx, outer + dir * 2, b.y + b.h / 2, 4 + Math.abs(Math.sin(t * 2 + dir)) * 1.5);
        }
        lay.nav.forEach((n, i) => {
            const it = LOBBY_NAV[i],
                on = v.focus === 'nav' && v.nav === i;
            if (tall ? i > 0 : i === 1 || i === 3) {
                ctx.fillStyle = 'rgba(233,185,73,0.5)';
                ctx.fillRect(n.x, n.y + n.h * 0.25, 1, n.h * 0.5);
            }
            const orb = (x: number, y: number, rr: number) => {
                const k = on ? 1.08 + 0.03 * Math.sin(t * 5) : 1;
                drawBadge(ctx, it.color, x, y, rr * k, on, t);
                drawEmblem(ctx, it.action, x, y, (rr * k) / 34, t, on);
                goldRing(ctx, x, y, rr * k, 1.6);
            };
            if (tall) {
                const rr = 12.5;
                orb(n.x + n.w / 2, n.y + rr + 5, rr);
                ctx.textAlign = 'center';
                ctx.font = `800 7px ${SANS}`;
                ctx.fillStyle = on ? '#ffe27a' : '#ffffff';
                ctx.fillText(it.label, n.x + n.w / 2, n.y + n.h - 7, n.w - 4);
                return;
            }
            const rr = 12;
            ctx.font = `800 9px ${SANS}`;
            const lw = Math.min(n.w - rr * 2 - 14, ctx.measureText(it.label).width);
            const x0 = n.x + n.w / 2 - (lw + rr * 2 + 7) / 2;
            orb(x0 + rr, n.y + n.h / 2, rr);
            ctx.textAlign = 'left';
            ctx.fillStyle = on ? '#ffe27a' : '#ffffff';
            ctx.fillText(it.label, x0 + rr * 2 + 7, n.y + n.h / 2 + 3.6, n.w - rr * 2 - 14);
        });
    }

    /**
     * The bar along the bottom on a phone: one dark violet capsule edged in gold, pointed at both ends with a star
     * at each point, and a dip of gold light in the middle where PLAY stands over it.
     */
    private phoneBar(b: Box, t: number): void {
        const ctx = this.ctx,
            tip = 9;
        /** Traces the bar, `inset` in from its edge. */
        const shape = (inset: number) => {
            const y0 = b.y + inset,
                y1 = b.y + b.h - inset,
                x0 = b.x + inset,
                x1 = b.x + b.w - inset,
                my = b.y + b.h / 2;
            ctx.beginPath();
            ctx.moveTo(x0, my);
            ctx.lineTo(x0 + tip, y0);
            ctx.lineTo(x1 - tip, y0);
            ctx.lineTo(x1, my);
            ctx.lineTo(x1 - tip, y1);
            ctx.lineTo(x0 + tip, y1);
            ctx.closePath();
        };
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.6)';
        ctx.shadowBlur = 10;
        const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
        g.addColorStop(0, 'rgba(60,30,116,0.97)');
        g.addColorStop(1, 'rgba(20,8,48,0.98)');
        ctx.fillStyle = g;
        shape(0);
        ctx.fill();
        ctx.restore();
        // The glow under PLAY.
        const cx = b.x + b.w / 2,
            lg = ctx.createRadialGradient(cx, b.y, 2, cx, b.y, 60);
        lg.addColorStop(0, 'rgba(255,200,90,0.35)');
        lg.addColorStop(1, 'rgba(255,200,90,0)');
        ctx.save();
        shape(0);
        ctx.clip();
        ctx.fillStyle = lg;
        ctx.fillRect(cx - 60, b.y, 120, b.h);
        ctx.restore();
        ctx.strokeStyle = goldGradient(ctx, b.y, b.y + b.h);
        ctx.lineWidth = 1.8;
        shape(0);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,230,160,0.25)';
        ctx.lineWidth = 0.7;
        shape(3.5);
        ctx.stroke();
        ctx.fillStyle = '#fff3c0';
        sparkle(ctx, b.x + 1, b.y + b.h / 2, 3.5 + Math.abs(Math.sin(t * 2)) * 1.3);
        sparkle(ctx, b.x + b.w - 1, b.y + b.h / 2, 3.5 + Math.abs(Math.sin(t * 2 + 1)) * 1.3);
    }

    /**
     * The PLAY button, raised in the middle of the bar: a heavy setting (a dark outline, a broad band of gold lit from
     * above, a bright bead and a dark groove), a glossy gold face, a play triangle and PLAY in heavy dark letters with a
     * light rim, and the jewelled star crest standing on top; light sweeps over it, more often while it has the cursor,
     * when it also glows.
     */
    private playButton(v: LobbyView, b: Box, t: number, tall: boolean): void {
        const ctx = this.ctx;
        const on = v.focus === 'mode';
        const r = b.h / 2,
            o = tall ? 4.5 : 6,
            cx = b.x + b.w / 2,
            cy = b.y + b.h / 2;
        /** Traces the capsule grown by `d` all round. */
        const cap = (d: number) => roundRect(ctx, b.x - d, b.y - d, b.w + 2 * d, b.h + 2 * d, r + d);
        // The setting: the dark outline (glowing while it has the cursor), then the band of gold.
        ctx.save();
        ctx.shadowColor = on ? '#ffb43c' : 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = on ? 20 + 6 * Math.sin(t * 5) : 12;
        ctx.fillStyle = '#1a0a08';
        cap(o + 1.8);
        ctx.fill();
        ctx.restore();
        const band = ctx.createLinearGradient(0, b.y - o, 0, b.y + b.h + o);
        band.addColorStop(0, '#fffbe0');
        band.addColorStop(0.22, '#ffd860');
        band.addColorStop(0.55, '#c47812');
        band.addColorStop(0.8, '#e8a42a');
        band.addColorStop(1, '#fff0b0');
        ctx.fillStyle = band;
        cap(o);
        ctx.fill();
        // A bright bead along the band's middle, then the dark groove round the face.
        ctx.strokeStyle = 'rgba(255,248,215,0.75)';
        ctx.lineWidth = 0.7;
        cap(o * 0.5);
        ctx.stroke();
        ctx.fillStyle = '#4a2008';
        cap(1.3);
        ctx.fill();
        // The face: bright gold, lighter while it has the cursor, with a gloss across its top and a warm glow at its
        // heart.
        const face = () => cap(0);
        const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
        g.addColorStop(0, on ? '#fffbd0' : '#fff2b0');
        g.addColorStop(0.42, on ? '#ffd640' : '#ffcc34');
        g.addColorStop(0.8, on ? '#f29a10' : '#e48a0c');
        g.addColorStop(1, on ? '#ffc840' : '#f6b432');
        ctx.fillStyle = g;
        face();
        ctx.fill();
        ctx.save();
        face();
        ctx.clip();
        const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, b.w * 0.5);
        glow.addColorStop(0, 'rgba(255,255,230,0.45)');
        glow.addColorStop(1, 'rgba(255,255,230,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.beginPath();
        ctx.ellipse(cx, b.y + b.h * 0.2, b.w * 0.44, b.h * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,252,230,0.8)';
        ctx.lineWidth = 0.9;
        roundRect(ctx, b.x + 1.3, b.y + 1.3, b.w - 2.6, b.h - 2.6, r - 1.3);
        ctx.stroke();
        ctx.restore();
        // A play triangle and PLAY, in heavy dark letters with a light rim.
        const size = b.h * 0.5;
        ctx.font = `900 ${size}px ${SANS}`;
        const tw = ctx.measureText('PLAY').width,
            tri = size * 0.6,
            gap = size * 0.28,
            x0 = cx - (tw + tri + gap) / 2,
            ty = cy + size * 0.36;
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(x0, cy - tri * 0.56);
        ctx.lineTo(x0 + tri, cy);
        ctx.lineTo(x0, cy + tri * 0.56);
        ctx.closePath();
        ctx.strokeStyle = 'rgba(255,248,214,0.9)';
        ctx.lineWidth = size * 0.14;
        ctx.stroke();
        ctx.fillStyle = '#3a1206';
        ctx.fill();
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(90,40,0,0.3)';
        ctx.fillText('PLAY', x0 + tri + gap + 0.6, ty + 1.2);
        ctx.strokeText('PLAY', x0 + tri + gap, ty);
        const ink = ctx.createLinearGradient(0, ty - size * 0.8, 0, ty);
        ink.addColorStop(0, '#6a2e10');
        ink.addColorStop(1, '#2a0c04');
        ctx.fillStyle = ink;
        ctx.fillText('PLAY', x0 + tri + gap, ty);
        ctx.restore();
        // The light sweeping over the face and the setting.
        shine(ctx, face, b.x, b.y, b.w, b.h, t, 1, on ? 2.6 : 4);
        shine(ctx, () => cap(o), b.x - o, b.y - o, b.w + 2 * o, b.h + 2 * o, t, 1.3, on ? 2.6 : 4);
        // The crest: the jewelled gold star standing on the setting's top, little stars twinkling beside it.
        ctx.save();
        ctx.translate(cx, b.y - o - 0.5);
        const ck = tall ? 0.11 : 0.14;
        ctx.scale(ck, ck);
        frameCrest(ctx, 0, 0, t);
        ctx.restore();
        ctx.fillStyle = '#fff6d8';
        for (const dir of [-1, 1]) {
            const k = Math.abs(Math.sin(t * 2.2 + dir));
            sparkle(ctx, cx + dir * b.w * 0.17, b.y - o + 2, 1.5 + k * 1.5);
        }
        sparkle(ctx, b.x + b.w * 0.12, b.y + b.h * 0.3, 1.2 + Math.abs(Math.sin(t * 3)) * 1.4);
        sparkle(ctx, b.x + b.w * 0.88, b.y + b.h * 0.72, 1.2 + Math.abs(Math.sin(t * 3 + 1.5)) * 1.4);
    }
}

/**
 * A gold edge round a shape traced by `trace` (between y0 and y1): a dark outline under a band of gold shaded from
 * light to dark (or the three colours of `tones`), `w` wide.
 */
export function goldEdge(
    ctx: CanvasRenderingContext2D,
    trace: () => void,
    y0: number,
    y1: number,
    tones?: [string, string, string],
    w = 1.5,
): void {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1a0a10';
    ctx.lineWidth = w + 1.6;
    trace();
    ctx.stroke();
    if (tones) {
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        g.addColorStop(0, tones[0]);
        g.addColorStop(0.45, tones[1]);
        g.addColorStop(1, tones[2]);
        ctx.strokeStyle = g;
    } else ctx.strokeStyle = goldGradient(ctx, y0, y1);
    ctx.lineWidth = w;
    trace();
    ctx.stroke();
    ctx.restore();
}

/** A glossy light across the top of a shape traced by `trace`, inside its box (x, y, w, h). */
export function gloss(
    ctx: CanvasRenderingContext2D,
    trace: () => void,
    x: number,
    y: number,
    w: number,
    h: number,
): void {
    ctx.save();
    trace();
    ctx.clip();
    const g = ctx.createLinearGradient(0, y, 0, y + h * 0.55);
    g.addColorStop(0, 'rgba(230,190,255,0.28)');
    g.addColorStop(1, 'rgba(230,190,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h * 0.55);
    ctx.restore();
}

/** A gold ring `w` wide round a circle `r` across centred on (x, y), on a dark outline. */
function goldRing(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, w: number): void {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#1a0a10';
    ctx.lineWidth = w + 1.4;
    ctx.stroke();
    ctx.strokeStyle = goldGradient(ctx, y - r, y + r);
    ctx.lineWidth = w;
    ctx.stroke();
}

/**
 * A lobby panel over the box `b`, rounded `r`: violet glass (a soft glow behind, a deep gradient, a light across its
 * top) in a gold frame with a finer gold line inside it and a gem at the middle of its top and foot, a light sweeping
 * over the gold every few seconds (`phase` into its cycle).
 */
function lobbyPanel(
    ctx: CanvasRenderingContext2D,
    b: { x: number; y: number; w: number; h: number },
    r: number,
    t: number,
    phase: number,
): void {
    const trace = () => roundRect(ctx, b.x, b.y, b.w, b.h, r);
    ctx.save();
    ctx.shadowColor = 'rgba(150,80,255,0.45)';
    ctx.shadowBlur = 16;
    const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
    g.addColorStop(0, 'rgba(58,28,112,0.94)');
    g.addColorStop(0.5, 'rgba(28,12,62,0.94)');
    g.addColorStop(1, 'rgba(40,18,84,0.94)');
    ctx.fillStyle = g;
    trace();
    ctx.fill();
    ctx.restore();
    gloss(ctx, trace, b.x, b.y, b.w, Math.min(b.h, 60));
    goldEdge(ctx, trace, b.y, b.y + b.h, undefined, 1.8);
    ctx.strokeStyle = 'rgba(255,214,120,0.35)';
    ctx.lineWidth = 0.6;
    roundRect(ctx, b.x + 3, b.y + 3, b.w - 6, b.h - 6, Math.max(1, r - 3));
    ctx.stroke();
    for (const y of [b.y, b.y + b.h]) {
        const cx = b.x + b.w / 2;
        ctx.fillStyle = '#1a0a10';
        ctx.beginPath();
        ctx.moveTo(cx, y - 4);
        ctx.lineTo(cx + 3.2, y);
        ctx.lineTo(cx, y + 4);
        ctx.lineTo(cx - 3.2, y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = goldGradient(ctx, y - 3, y + 3);
        ctx.beginPath();
        ctx.moveTo(cx, y - 3);
        ctx.lineTo(cx + 2.2, y);
        ctx.lineTo(cx, y + 3);
        ctx.lineTo(cx - 2.2, y);
        ctx.closePath();
        ctx.fill();
    }
    shine(ctx, trace, b.x, b.y, b.w, b.h, t, phase, 7);
}

/** A switch over (x, y, w, h): a dark track in a gold edge with its knob, green and to the right when `on`. */
function toggle(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, on: boolean): void {
    const trace = () => roundRect(ctx, x, y, w, h, h / 2);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, on ? '#1e8a48' : '#2a2048');
    g.addColorStop(1, on ? '#5ef08a' : '#4a3a78');
    ctx.fillStyle = g;
    trace();
    ctx.fill();
    goldEdge(ctx, trace, y, y + h, undefined, 0.9);
    const kx = on ? x + w - h / 2 : x + h / 2;
    const kg = ctx.createRadialGradient(kx - 1, y + h / 2 - 1.5, 0.5, kx, y + h / 2, h / 2);
    kg.addColorStop(0, '#ffffff');
    kg.addColorStop(1, '#d8d0f0');
    ctx.fillStyle = kg;
    ctx.beginPath();
    ctx.arc(kx, y + h / 2, h / 2 - 1.2, 0, Math.PI * 2);
    ctx.fill();
}

/** A small round violet orb `r` across centred on (x, y) in a gold ring, for an icon to sit in. */
function smallOrb(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, '#6a3ab8');
    g.addColorStop(1, '#1e0c44');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    goldRing(ctx, x, y, r, 1.1);
}

/**
 * A swept gold wing from (x, y), `len` long, reaching out and up toward `dir` (−1 left, 1 right) as on the painted
 * PLAY: five feathers, the upper ones longest, each pale gold shading to deep gold on a dark outline.
 */
export function sweptWing(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, dir: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    // Lowest feather first, so the upper ones lie over them.
    for (let i = 0; i < 5; i++) {
        const a = -0.12 - i * 0.2,
            l = len * (0.55 + i * 0.11),
            w = len * (0.13 + i * 0.008);
        ctx.save();
        ctx.rotate(a);
        /** Traces a feather: a long leaf, round at its root and pointed at its tip. */
        const feather = (d: number) => {
            ctx.beginPath();
            ctx.moveTo(-d, 0);
            ctx.quadraticCurveTo(l * 0.35, -w - d, l + d, -w * 0.15);
            ctx.quadraticCurveTo(l * 0.45, w + d, -d, 0);
            ctx.closePath();
        };
        ctx.fillStyle = '#2a0e04';
        feather(0.8);
        ctx.fill();
        const g = ctx.createLinearGradient(0, -w, 0, w);
        g.addColorStop(0, '#fffbe8');
        g.addColorStop(0.4, '#ffd65a');
        g.addColorStop(1, '#b8640c');
        ctx.fillStyle = g;
        feather(0);
        ctx.fill();
        ctx.restore();
    }
    ctx.restore();
}
