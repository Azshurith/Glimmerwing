// The winged heading at the top of every menu screen, drawn in code the one way everywhere: the screen's name in big
// gold capitals with a feathered gold wing either side.
import { TITLE } from '@/render/theme';

/** The heading's proportions, in sizes (its letters' height): the gap to the wings, each wing's span and a margin past them. */
const GAP = 0.3,
    WING = 1.55,
    REACH = 0.1;

/** How far the heading reaches either side of its middle, in units of `size`, beyond half its text's width. */
export const featherReach = (wings = 1): number => (GAP + WING + REACH) * wings;

/**
 * A screen's heading, centred on (cx, y), the middle of its letters, `size` high: the name in gold capitals (a dark
 * edge, a soft warm glow) with a feathered wing either side. `wings` below 1 draws the wings smaller and closer for a
 * long heading on a narrow screen; `maxW`, when given, scales the whole heading down to fit that width.
 */
export function featherTitle(
    ctx: CanvasRenderingContext2D,
    text: string,
    cx: number,
    y: number,
    size: number,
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
    for (const dir of [-1, 1])
        featherWing(ctx, cx + dir * (tw / 2 + s * GAP * wings), y + s * 0.18, s * WING * wings, dir);
    letters(ctx, text, cx, y, s);
    ctx.restore();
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
