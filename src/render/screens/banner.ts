// A guild's banner, drawn in code: a gold pole with pointed finials, the cloth in one of five shapes and eight
// colours with a pattern over it, a gold frame round its edge (plain, laurelled, gilded, crowned or royal) and a gold
// emblem in the middle (twelve of them). Laid out 100 × 130 and scaled to the box it's given.
import { BANNER_COLORS } from '@/data/guilds';
import type { GuildBanner } from '@/types';

/** The gold the frame, pole and emblem are cast in, lit from above, between `y0` and `y1`. */
function gold(ctx: CanvasRenderingContext2D, y0: number, y1: number): CanvasGradient {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#fff4c0');
    g.addColorStop(0.45, '#f2b53a');
    g.addColorStop(1, '#a8600e');
    return g;
}

/** Trace the cloth of shape `shape` (in the banner's 100 × 130 units), inset by `i`. */
function cloth(ctx: CanvasRenderingContext2D, shape: number, i = 0): void {
    const l = 16 + i,
        r = 84 - i,
        t = 15 + i;
    ctx.beginPath();
    ctx.moveTo(l, t);
    ctx.lineTo(r, t);
    switch (shape) {
        case 1: // Swallowtail: a notch cut up from the foot.
            ctx.lineTo(r, 122 - i);
            ctx.lineTo(50, 100 - i * 0.4);
            ctx.lineTo(l, 122 - i);
            break;
        case 2: // Pennant: tapering to a point.
            ctx.lineTo(r, 62);
            ctx.lineTo(50, 126 - i * 1.6);
            ctx.lineTo(l, 62);
            break;
        case 3: // Tasselled: three scallops along the foot.
            ctx.lineTo(r, 106 - i);
            for (let k = 0; k < 3; k++) {
                const x0 = r - ((r - l) * k) / 3,
                    x1 = r - ((r - l) * (k + 1)) / 3;
                ctx.quadraticCurveTo((x0 + x1) / 2, 120 - i, x1, 106 - i);
            }
            break;
        case 4: // Rounded: a half circle for a foot.
            ctx.lineTo(r, 92);
            ctx.arc(50, 92, (r - l) / 2, 0, Math.PI);
            break;
        default: // Shield: straight down, then curving in to a point.
            ctx.lineTo(r, 86);
            ctx.quadraticCurveTo(r, 110 - i * 0.5, 50, 126 - i * 1.4);
            ctx.quadraticCurveTo(l, 110 - i * 0.5, l, 86);
    }
    ctx.closePath();
}

/**
 * Draw `b` in the box (x, y, w, h): the pole across its top, the cloth hanging under it. `t` is the time, for the
 * frames' and emblem's glints.
 */
export function drawBanner(
    ctx: CanvasRenderingContext2D,
    b: GuildBanner,
    x: number,
    y: number,
    w: number,
    h: number,
    t: number,
): void {
    const k = Math.min(w / 100, h / 130);
    ctx.save();
    ctx.translate(x + (w - 100 * k) / 2, y + (h - 130 * k) / 2);
    ctx.scale(k, k);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const [light, dark] = BANNER_COLORS[b.color] ?? BANNER_COLORS[0];
    // The cloth: its colour, darker at the folds down each side, and its pattern.
    cloth(ctx, b.shape);
    const fill = ctx.createLinearGradient(16, 0, 84, 0);
    fill.addColorStop(0, dark);
    fill.addColorStop(0.18, light);
    fill.addColorStop(0.5, light);
    fill.addColorStop(0.82, light);
    fill.addColorStop(1, dark);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.save();
    cloth(ctx, b.shape);
    ctx.clip();
    pattern(ctx, b.pattern, dark);
    const shade = ctx.createLinearGradient(0, 15, 0, 126);
    shade.addColorStop(0, 'rgba(0,0,0,0.3)');
    shade.addColorStop(0.2, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 100, 130);
    ctx.restore();
    // The frame round its edge.
    frame(ctx, b.shape, b.frame, t);
    // The pole across the top, with pointed finials and a gem in the middle.
    ctx.fillStyle = gold(ctx, 8, 16);
    ctx.strokeStyle = '#3a1a06';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.rect(6, 9, 88, 6);
    ctx.fill();
    ctx.stroke();
    for (const dir of [-1, 1]) {
        const ex = 50 + dir * 48;
        ctx.beginPath();
        ctx.moveTo(ex - dir * 4, 7);
        ctx.lineTo(ex + dir * 4, 12);
        ctx.lineTo(ex - dir * 4, 17);
        ctx.closePath();
        ctx.fillStyle = gold(ctx, 7, 17);
        ctx.fill();
        ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(50, 3);
    ctx.lineTo(56, 12);
    ctx.lineTo(50, 21);
    ctx.lineTo(44, 12);
    ctx.closePath();
    ctx.fillStyle = gold(ctx, 3, 21);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e83a6a';
    ctx.beginPath();
    ctx.arc(50, 12, 2.6, 0, Math.PI * 2);
    ctx.fill();
    // The emblem in the middle of the cloth.
    emblem(ctx, b.emblem, 50, b.shape === 2 ? 52 : 60, 32, t);
    ctx.restore();
}

/** The cloth's pattern, in its darker tone (or a light one), drawn over the clip of the cloth. */
function pattern(ctx: CanvasRenderingContext2D, p: number, dark: string): void {
    ctx.fillStyle = dark;
    ctx.globalAlpha = 0.45;
    if (p === 1) for (const sx of [28, 46, 64]) ctx.fillRect(sx, 0, 8, 130);
    else if (p === 2) {
        ctx.beginPath();
        ctx.moveTo(0, 40);
        ctx.lineTo(50, 80);
        ctx.lineTo(100, 40);
        ctx.lineTo(100, 58);
        ctx.lineTo(50, 98);
        ctx.lineTo(0, 58);
        ctx.closePath();
        ctx.fill();
    } else if (p === 3) {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = '#ffffff';
        for (const [sx, sy] of [
            [26, 28],
            [74, 28],
            [26, 92],
            [74, 92],
            [50, 108],
        ])
            starPath(ctx, sx, sy, 4, 1.6);
    } else if (p === 4) ctx.fillRect(50, 0, 50, 130);
    ctx.globalAlpha = 1;
}

/** Fill a four-pointed star `r` long and `q` at its waist, centred on (x, y). */
function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, q: number): void {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 - Math.PI / 2,
            rr = i % 2 ? q : r;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
}

/** The frame round the cloth: none, a gold line, a line with laurels, a double gilded edge, crowned, or royal. */
function frame(ctx: CanvasRenderingContext2D, shape: number, f: number, t: number): void {
    if (f === 0) {
        cloth(ctx, shape);
        ctx.strokeStyle = 'rgba(20,6,10,0.8)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        return;
    }
    cloth(ctx, shape);
    ctx.strokeStyle = '#3a1a06';
    ctx.lineWidth = f >= 3 ? 7 : 5;
    ctx.stroke();
    ctx.strokeStyle = gold(ctx, 15, 126);
    ctx.lineWidth = f >= 3 ? 4.5 : 3;
    ctx.stroke();
    if (f >= 3) {
        cloth(ctx, shape, 6);
        ctx.strokeStyle = gold(ctx, 20, 120);
        ctx.lineWidth = 1.2;
        ctx.stroke();
    }
    if (f === 2 || f >= 4) {
        // Laurel sprigs curving up either side of the emblem.
        ctx.fillStyle = gold(ctx, 40, 90);
        for (const dir of [-1, 1])
            for (let i = 0; i < 6; i++) {
                const a = Math.PI / 2 + dir * (0.5 + i * 0.36);
                ctx.save();
                ctx.translate(50 + Math.cos(a) * 21, 60 + Math.sin(a) * 21);
                ctx.rotate(a + (dir * Math.PI) / 2 + dir * 0.5);
                ctx.beginPath();
                ctx.ellipse(0, 0, 3.2, 1.4, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
    }
    if (f >= 4) {
        // A small crown over the pole's gem.
        ctx.fillStyle = gold(ctx, -6, 4);
        ctx.strokeStyle = '#3a1a06';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(42, 4);
        ctx.lineTo(41, -5);
        ctx.lineTo(46, -1);
        ctx.lineTo(50, -8);
        ctx.lineTo(54, -1);
        ctx.lineTo(59, -5);
        ctx.lineTo(58, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }
    if (f >= 5) {
        // Gems at the cloth's top corners, glinting now and then.
        for (const gx of [20, 80]) {
            ctx.fillStyle = '#e83a6a';
            ctx.beginPath();
            ctx.arc(gx, 20, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = `rgba(255,255,255,${0.4 + 0.4 * Math.max(0, Math.sin(t * 2 + gx))})`;
            ctx.beginPath();
            ctx.arc(gx - 0.8, 19.2, 1, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

/** The emblem `e`, about `s` across, centred on (x, y), cast in gold with a dark edge. */
export function emblem(ctx: CanvasRenderingContext2D, e: number, x: number, y: number, s: number, t: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 24, s / 24);
    ctx.fillStyle = gold(ctx, -12, 12);
    ctx.strokeStyle = '#3a1a06';
    ctx.lineWidth = 1.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    /** Fill and edge the path traced so far. */
    const cast = () => {
        ctx.fill();
        ctx.stroke();
    };
    ctx.beginPath();
    switch (e) {
        case 1: // Lily: a tall petal, two curling side petals and a band.
            ctx.moveTo(0, -12);
            ctx.quadraticCurveTo(5, -4, 0, 4);
            ctx.quadraticCurveTo(-5, -4, 0, -12);
            cast();
            for (const d of [-1, 1]) {
                ctx.beginPath();
                ctx.moveTo(d * 1.5, 3);
                ctx.quadraticCurveTo(d * 12, -6, d * 9, 3);
                ctx.quadraticCurveTo(d * 7, 0, d * 3, 6);
                ctx.closePath();
                cast();
            }
            ctx.beginPath();
            ctx.rect(-6, 4, 12, 3);
            cast();
            ctx.beginPath();
            ctx.moveTo(-3, 7);
            ctx.lineTo(0, 12);
            ctx.lineTo(3, 7);
            ctx.closePath();
            cast();
            break;
        case 2: // Lion: a scalloped mane round a face.
            for (let i = 0; i < 12; i++) {
                const a = (i * Math.PI) / 6;
                ctx.lineTo(Math.cos(a) * 11.5, Math.sin(a) * 11.5);
                ctx.lineTo(Math.cos(a + Math.PI / 12) * 9, Math.sin(a + Math.PI / 12) * 9);
            }
            ctx.closePath();
            cast();
            ctx.beginPath();
            ctx.arc(0, 1, 6.5, 0, Math.PI * 2);
            ctx.fillStyle = '#ffe39a';
            cast();
            ctx.fillStyle = '#3a1a06';
            for (const d of [-1, 1]) {
                ctx.beginPath();
                ctx.arc(d * 2.4, -0.5, 0.9, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.beginPath();
            ctx.moveTo(-1.5, 2.5);
            ctx.lineTo(1.5, 2.5);
            ctx.lineTo(0, 4);
            ctx.closePath();
            ctx.fill();
            break;
        case 3: // Dragon: a horned head in profile.
            ctx.moveTo(-10, 8);
            ctx.lineTo(-8, -2);
            ctx.lineTo(-12, -10);
            ctx.lineTo(-4, -6);
            ctx.lineTo(2, -9);
            ctx.lineTo(4, -5);
            ctx.lineTo(12, -2);
            ctx.lineTo(10, 2);
            ctx.lineTo(4, 2);
            ctx.lineTo(8, 6);
            ctx.lineTo(0, 6);
            ctx.lineTo(-2, 12);
            ctx.closePath();
            cast();
            ctx.fillStyle = '#e83a6a';
            ctx.beginPath();
            ctx.arc(2, -3, 1.2, 0, Math.PI * 2);
            ctx.fill();
            break;
        case 4: // Swords: two blades crossed, hilts at the foot.
            for (const d of [-1, 1]) {
                ctx.save();
                ctx.rotate(d * 0.7);
                ctx.beginPath();
                ctx.moveTo(-1.6, 6);
                ctx.lineTo(-1.6, -11);
                ctx.lineTo(0, -14);
                ctx.lineTo(1.6, -11);
                ctx.lineTo(1.6, 6);
                ctx.closePath();
                cast();
                ctx.beginPath();
                ctx.rect(-5, 6, 10, 2);
                cast();
                ctx.beginPath();
                ctx.rect(-1, 8, 2, 5);
                cast();
                ctx.restore();
            }
            break;
        case 5: // Wings: a pair either side of a star.
            for (const d of [-1, 1]) {
                ctx.beginPath();
                ctx.moveTo(d * 3, 2);
                ctx.quadraticCurveTo(d * 10, -12, d * 14, -8);
                ctx.lineTo(d * 11, -4);
                ctx.lineTo(d * 13, -1);
                ctx.lineTo(d * 9, 1);
                ctx.lineTo(d * 10, 4);
                ctx.quadraticCurveTo(d * 6, 6, d * 3, 4);
                ctx.closePath();
                cast();
            }
            ctx.beginPath();
            starPath(ctx, 0, 0, 6, 2.2);
            ctx.stroke();
            break;
        case 6: // Crown.
            ctx.moveTo(-11, 8);
            ctx.lineTo(-12, -6);
            ctx.lineTo(-5, 0);
            ctx.lineTo(0, -10);
            ctx.lineTo(5, 0);
            ctx.lineTo(12, -6);
            ctx.lineTo(11, 8);
            ctx.closePath();
            cast();
            ctx.fillStyle = '#e83a6a';
            for (const gx of [-6, 0, 6]) {
                ctx.beginPath();
                ctx.arc(gx, 4, 1.3, 0, Math.PI * 2);
                ctx.fill();
            }
            break;
        case 7: // Laurel: a wreath of leaves, open at the top.
            for (const d of [-1, 1])
                for (let i = 0; i < 7; i++) {
                    const a = Math.PI / 2 + d * (0.3 + i * 0.36);
                    ctx.save();
                    ctx.translate(Math.cos(a) * 9.5, Math.sin(a) * 9.5);
                    ctx.rotate(a + (d * Math.PI) / 2 + d * 0.45);
                    ctx.beginPath();
                    ctx.ellipse(0, 0, 3.6, 1.7, 0, 0, Math.PI * 2);
                    cast();
                    ctx.restore();
                }
            break;
        case 8: // Eagle: spread wings, a head and a tail.
            ctx.moveTo(0, -8);
            ctx.lineTo(3, -5);
            ctx.lineTo(13, -9);
            ctx.lineTo(10, -3);
            ctx.lineTo(13, -2);
            ctx.lineTo(5, 3);
            ctx.lineTo(4, 10);
            ctx.lineTo(0, 7);
            ctx.lineTo(-4, 10);
            ctx.lineTo(-5, 3);
            ctx.lineTo(-13, -2);
            ctx.lineTo(-10, -3);
            ctx.lineTo(-13, -9);
            ctx.lineTo(-3, -5);
            ctx.closePath();
            cast();
            ctx.beginPath();
            ctx.arc(0, -9, 2.6, 0, Math.PI * 2);
            cast();
            break;
        case 9: // Rose: rings of petals round a heart.
            for (let ring = 0; ring < 3; ring++) {
                const r = 11 - ring * 3.5;
                ctx.beginPath();
                for (let i = 0; i < 5; i++) {
                    const a = (i * Math.PI * 2) / 5 + ring * 0.6;
                    ctx.arc(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, r * 0.55, 0, Math.PI * 2);
                }
                cast();
            }
            break;
        case 10: // Tower: battlements, a body and a door.
            ctx.moveTo(-8, 12);
            ctx.lineTo(-8, -6);
            for (const bx of [-8, -3, 2]) {
                ctx.lineTo(bx, -11);
                ctx.lineTo(bx + 3, -11);
                ctx.lineTo(bx + 3, -6);
                ctx.lineTo(bx + 5, -6);
            }
            ctx.lineTo(8, -11);
            ctx.lineTo(8, 12);
            ctx.closePath();
            cast();
            ctx.fillStyle = '#3a1a06';
            ctx.beginPath();
            ctx.moveTo(-3, 12);
            ctx.lineTo(-3, 5);
            ctx.arc(0, 5, 3, Math.PI, 0);
            ctx.lineTo(3, 12);
            ctx.closePath();
            ctx.fill();
            break;
        case 11: // Moon: a crescent and a small star.
            ctx.arc(0, 0, 11, 0.45 * Math.PI, 1.85 * Math.PI);
            ctx.arc(4, -2, 8.5, 1.8 * Math.PI, 0.5 * Math.PI, true);
            ctx.closePath();
            cast();
            ctx.beginPath();
            starPath(ctx, 7, -1, 4.5, 1.6);
            ctx.stroke();
            break;
        default: // Star: four points, a glint across it now and then.
            starPath(ctx, 0, 0, 13, 4);
            ctx.stroke();
            ctx.fillStyle = `rgba(255,255,240,${0.5 * Math.max(0, Math.sin(t * 1.6))})`;
            starPath(ctx, 0, 0, 5, 1.6);
    }
    ctx.restore();
}
