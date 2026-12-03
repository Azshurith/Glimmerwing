// The phone's tray of medallions along the foot of Characters and Maps: a few at a time, roomy enough for fingers,
// with a round ◀ and ▶ button at its ends that step through the rest (the window follows the one in view).
import { goldGradient, ornatePanel } from './ornate';

/** How many medallions a phone's tray shows at once. */
export const TRAY_SHOWN = 4;

/** A medallion's place on the tray (`shown` false for one scrolled out of it, which sits far off screen). */
export interface TraySlot {
    x: number;
    y: number;
    r: number;
    shown: boolean;
}

/** A phone tray laid out: its medallions, its capsule's box and its two buttons (◀ first). */
export interface PhoneTray {
    meds: TraySlot[];
    box: { x: number; y: number; w: number; h: number };
    arrows: { x: number; y: number; r: number }[];
}

/**
 * Lay out a phone tray of `n` medallions across a view `W` wide, their middles at height `y`, each `r` round and `gap`
 * apart, showing the `TRAY_SHOWN` round `index` (the one in view second from the left, where the ends allow).
 * `below` is extra room under the medallions inside the capsule (for name tags).
 */
export function phoneTray(
    n: number,
    index: number,
    W: number,
    y: number,
    r: number,
    gap: number,
    below = 0,
): PhoneTray {
    const shown = Math.min(n, TRAY_SHOWN);
    const first = Math.max(0, Math.min(n - shown, index - 1));
    const x0 = W / 2 - ((shown - 1) * gap) / 2;
    const meds = Array.from({ length: n }, (_, i) =>
        i >= first && i < first + shown
            ? { x: x0 + (i - first) * gap, y, r, shown: true }
            : { x: -10000, y, r: 0, shown: false },
    );
    const half = ((shown - 1) * gap) / 2 + r + 9;
    const box = { x: W / 2 - half, y: y - r - 6, w: half * 2, h: r * 2 + 12 + below };
    const ar = r * 0.72,
        ay = box.y + box.h / 2;
    return {
        meds,
        box,
        arrows: [
            { x: box.x - ar - 3, y: ay, r: ar },
            { x: box.x + box.w + ar + 3, y: ay, r: ar },
        ],
    };
}

/**
 * Draw a phone tray's capsule and its ◀ ▶ buttons, with a faint gold chevron inside each end while more medallions
 * lie that way.
 */
export function drawPhoneTray(ctx: CanvasRenderingContext2D, tray: PhoneTray, t: number): void {
    const { box, arrows, meds } = tray;
    ornatePanel(ctx, box, box.h / 2);
    const firstShown = meds.findIndex(m => m.shown),
        lastShown = meds.length - 1 - [...meds].reverse().findIndex(m => m.shown);
    const more = [firstShown > 0, lastShown < meds.length - 1];
    arrows.forEach((a, k) => {
        const d = k ? 1 : -1;
        // A little nudge outwards now and then, so the buttons read as something to press.
        const nudge = Math.max(0, Math.sin(t * 3 + k)) * 1.2 * d;
        arrowButton(ctx, a.x + nudge, a.y, a.r, d);
        if (more[k]) {
            const cx = d < 0 ? box.x + 6 : box.x + box.w - 6,
                cy = a.y,
                s = 3.2;
            ctx.save();
            ctx.globalAlpha = 0.45 + 0.35 * Math.abs(Math.sin(t * 2.5));
            ctx.fillStyle = goldGradient(ctx, cy - s, cy + s);
            ctx.beginPath();
            ctx.moveTo(cx + d * s * 0.6, cy);
            ctx.lineTo(cx - d * s * 0.4, cy - s);
            ctx.lineTo(cx - d * s * 0.4, cy + s);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }
    });
}

/**
 * A round gold-ringed button with a gold arrow, centred on (cx, cy) with radius `br`, pointing left (`d` -1) or right
 * (1), like the ends of the landscape trays.
 */
export function arrowButton(ctx: CanvasRenderingContext2D, cx: number, cy: number, br: number, d: -1 | 1): void {
    const s = br * 0.5;
    const gold = ctx.createLinearGradient(0, cy - br, 0, cy + br);
    gold.addColorStop(0, '#fff4c0');
    gold.addColorStop(0.5, '#d99a2a');
    gold.addColorStop(1, '#ffe7a0');
    const disc = ctx.createRadialGradient(cx, cy - br * 0.4, br * 0.1, cx, cy, br);
    disc.addColorStop(0, '#6a36b8');
    disc.addColorStop(1, '#22103e');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(cx, cy, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = gold;
    ctx.lineWidth = Math.max(1, br * 0.09);
    ctx.stroke();
    const ag = ctx.createLinearGradient(0, cy - s, 0, cy + s);
    ag.addColorStop(0, '#fff6d0');
    ag.addColorStop(0.5, '#ffc23a');
    ag.addColorStop(1, '#d97a10');
    ctx.save();
    ctx.shadowColor = 'rgba(255,190,70,0.7)';
    ctx.shadowBlur = br * 0.4;
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.moveTo(cx + d * s * 1.05, cy);
    ctx.lineTo(cx - d * s * 0.6, cy - s);
    ctx.lineTo(cx - d * s * 0.6, cy + s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}
