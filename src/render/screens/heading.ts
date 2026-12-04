// The winged heading at the top of every menu screen, drawn in code the one way everywhere: the screen's name in big
// gold capitals, a feathered gold wing either side, and a gold flourish under it that thins to fine curls at its ends
// with a glowing star-gem at its middle.
import { TITLE } from '@/render/theme';

/** The heading's proportions, in sizes (its letters' height): the gap to the wings, each wing's span and the rule's reach past them. */
const GAP = 0.3,
    WING = 1.55,
    REACH = 0.5;

/** How far the heading reaches either side of its middle, in units of `size`, beyond half its text's width. */
export const featherReach = (wings = 1): number => (GAP + WING + REACH) * wings;

/**
 * A screen's heading, centred on (cx, y), the middle of its letters, `size` high: the name in gold capitals (a dark
 * edge, a soft warm glow), a feathered wing either side, and the flourish with its gem under it. `wings` below 1 draws
 * the wings and flourish smaller and closer for a long heading on a narrow screen; `maxW`, when given, scales the
 * whole heading down to fit that width. `t` makes the gem twinkle.
 */
export function featherTitle(
    ctx: CanvasRenderingContext2D,
    text: string,
    cx: number,
    y: number,
    size: number,
    t: number,
    wings = 1,
    maxW = Infinity,
): void {
    ctx.save();
    ctx.font = `900 ${size}px ${TITLE}`;
    const tw = ctx.measureText(text).width;
    const half = tw / 2 + size * featherReach(wings);
    if (half * 2 > maxW) {
        const k = maxW / (half * 2);
        ctx.translate(cx, y);
        ctx.scale(k, k);
        ctx.translate(-cx, -y);
    }
    const s = size;
    // A warm haze behind it all.
    const haze = ctx.createRadialGradient(cx, y, 0, cx, y, half);
    haze.addColorStop(0, 'rgba(255,170,70,0.16)');
    haze.addColorStop(0.6, 'rgba(160,70,200,0.08)');
    haze.addColorStop(1, 'rgba(160,70,200,0)');
    ctx.fillStyle = haze;
    ctx.beginPath();
    ctx.ellipse(cx, y + s * 0.1, half, s * 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
    flourish(ctx, cx, y + s * 0.62, half, s, wings, t);
    for (const dir of [-1, 1])
        featherWing(ctx, cx + dir * (tw / 2 + s * GAP * wings), y + s * 0.18, s * WING * wings, dir);
    letters(ctx, text, cx, y, s);
    ctx.restore();
}

/** The heading inside box `b` (x, y, w, h) of whatever units the caller draws in: as big as fits, centred. */
export function featherTitleIn(ctx: CanvasRenderingContext2D, text: string, b: readonly number[], t: number): void {
    const [x, y, w, h] = b;
    featherTitle(ctx, text, x + w / 2, y + h * 0.42, h * 0.46, t, 1, w);
}

/** The name: a dark drop and edge, then gold from pale at the top through deep amber, glowing softly. */
function letters(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, s: number): void {
    const base = y + s * 0.36;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(20,6,30,0.75)';
    ctx.fillText(text, cx + s * 0.04, base + s * 0.07);
    ctx.strokeStyle = '#3a1406';
    ctx.lineWidth = s * 0.13;
    ctx.strokeText(text, cx, base);
    const g = ctx.createLinearGradient(0, base - s * 0.72, 0, base);
    g.addColorStop(0, '#fffbe6');
    g.addColorStop(0.38, '#ffe17a');
    g.addColorStop(0.62, '#f6b02c');
    g.addColorStop(1, '#b9600e');
    ctx.save();
    ctx.shadowColor = 'rgba(255,170,60,0.55)';
    ctx.shadowBlur = s * 0.45;
    ctx.fillStyle = g;
    ctx.fillText(text, cx, base);
    ctx.restore();
    // A thin bright line along the letters' tops.
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 4000, base - s * 0.74, 8000, s * 0.16);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,240,0.55)';
    ctx.fillText(text, cx, base);
    ctx.restore();
}

/**
 * A gold wing spreading `dir` (−1 left, 1 right) from its root at (x, y), `span` across: one bird's wing in
 * silhouette, its leading edge arching up and out to a raised tip, four rounded feathers fanning down its trailing
 * edge, each parted from the next by a dark line, a bright edge along its top and a dark outline round it all.
 */
function featherWing(ctx: CanvasRenderingContext2D, x: number, y: number, span: number, dir: number): void {
    ctx.save();
    ctx.translate(x, y);
    // Raised a little, so it sweeps up away from the name.
    ctx.rotate(dir * -0.16);
    ctx.scale(dir * span, span);
    // The outline, in units of the span: up the leading edge to the tip, then back along the feathers' rounded ends.
    const outline = () => {
        ctx.beginPath();
        ctx.moveTo(0, 0.06);
        ctx.bezierCurveTo(0.18, -0.26, 0.6, -0.5, 1, -0.5);
        ctx.quadraticCurveTo(0.98, -0.36, 0.78, -0.33);
        ctx.quadraticCurveTo(0.9, -0.2, 0.76, -0.13);
        ctx.quadraticCurveTo(0.8, 0.01, 0.58, 0.02);
        ctx.quadraticCurveTo(0.58, 0.14, 0.36, 0.12);
        ctx.quadraticCurveTo(0.2, 0.16, 0, 0.06);
        ctx.closePath();
    };
    const px = 1 / span;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // A dark edge and a soft warm glow, then the gold.
    ctx.save();
    ctx.shadowColor = 'rgba(255,170,60,0.5)';
    ctx.shadowBlur = span * 0.25;
    outline();
    ctx.strokeStyle = '#3a1406';
    ctx.lineWidth = 3.2 * px;
    ctx.stroke();
    ctx.restore();
    const g = ctx.createLinearGradient(0, -0.5, 0, 0.16);
    g.addColorStop(0, '#fffbe2');
    g.addColorStop(0.3, '#ffe07a');
    g.addColorStop(0.65, '#f2a428');
    g.addColorStop(1, '#a8520c');
    outline();
    ctx.fillStyle = g;
    ctx.fill();
    // The partings between the feathers, from each notch back toward the root.
    ctx.strokeStyle = 'rgba(110,46,8,0.85)';
    ctx.lineWidth = 1.4 * px;
    for (const [nx, ny] of [
        [0.78, -0.33],
        [0.76, -0.13],
        [0.58, 0.02],
    ]) {
        ctx.beginPath();
        ctx.moveTo(nx, ny);
        ctx.quadraticCurveTo(nx * 0.55, ny * 0.6 - 0.04, nx * 0.25, ny * 0.3 - 0.02);
        ctx.stroke();
    }
    // Light along the leading edge.
    ctx.strokeStyle = 'rgba(255,255,236,0.85)';
    ctx.lineWidth = 1.6 * px;
    ctx.beginPath();
    ctx.moveTo(0.06, -0.02);
    ctx.bezierCurveTo(0.22, -0.26, 0.6, -0.44, 0.94, -0.46);
    ctx.stroke();
    ctx.restore();
}

/**
 * The flourish under the name at height `y`, reaching `half` either side of `cx`: a gold line thickest at the middle,
 * thinning to curls that lift at its ends, little spurs either side of the middle and a glowing four-pointed gem on it.
 */
function flourish(
    ctx: CanvasRenderingContext2D,
    cx: number,
    y: number,
    half: number,
    s: number,
    wings: number,
    t: number,
): void {
    const th = s * 0.065,
        lift = s * 0.22 * wings;
    ctx.save();
    const g = ctx.createLinearGradient(0, y - lift, 0, y + th);
    g.addColorStop(0, '#fff3c0');
    g.addColorStop(0.5, '#ffc94a');
    g.addColorStop(1, '#c0700f');
    ctx.fillStyle = g;
    ctx.shadowColor = 'rgba(255,170,60,0.6)';
    ctx.shadowBlur = s * 0.35;
    // Each half: from the middle (thick) out to a point that curls up at the end.
    ctx.beginPath();
    for (const dir of [-1, 1]) {
        const ex = cx + dir * half,
            ey = y - lift;
        ctx.moveTo(cx, y - th);
        ctx.bezierCurveTo(cx + dir * half * 0.5, y - th * 0.6, cx + dir * half * 0.85, y, ex, ey);
        ctx.bezierCurveTo(cx + dir * half * 0.84, y + th * 0.5, cx + dir * half * 0.5, y + th * 0.7, cx, y + th);
        ctx.closePath();
    }
    ctx.fill();
    ctx.shadowColor = 'transparent';
    // Spurs either side of the gem, pointing out along the line.
    for (const dir of [-1, 1]) {
        const x0 = cx + dir * s * 0.32;
        ctx.beginPath();
        ctx.moveTo(x0, y - th * 2.2);
        ctx.lineTo(x0 + dir * s * 0.75, y);
        ctx.lineTo(x0, y + th * 2.2);
        ctx.closePath();
        ctx.fill();
    }
    // The gem: a glow, a tall four-pointed star in gold, a bright core.
    const pulse = 0.85 + 0.15 * Math.sin(t * 2.4);
    const glow = ctx.createRadialGradient(cx, y, 0, cx, y, s * 0.9);
    glow.addColorStop(0, `rgba(255,230,150,${0.65 * pulse})`);
    glow.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, y, s * 0.9, 0, Math.PI * 2);
    ctx.fill();
    const star = (rx: number, ry: number, k: number) => {
        ctx.beginPath();
        ctx.moveTo(cx, y - ry);
        ctx.quadraticCurveTo(cx + rx * k, y - ry * k, cx + rx, y);
        ctx.quadraticCurveTo(cx + rx * k, y + ry * k, cx, y + ry);
        ctx.quadraticCurveTo(cx - rx * k, y + ry * k, cx - rx, y);
        ctx.quadraticCurveTo(cx - rx * k, y - ry * k, cx, y - ry);
        ctx.closePath();
    };
    star(s * 0.3, s * 0.44, 0.18);
    ctx.strokeStyle = '#3a1406';
    ctx.lineWidth = Math.max(0.5, s * 0.05);
    ctx.stroke();
    ctx.fillStyle = g;
    ctx.fill();
    star(s * 0.12, s * 0.19 * pulse, 0.2);
    ctx.fillStyle = '#fffbe6';
    ctx.fill();
    ctx.restore();
}
