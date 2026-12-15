import type { Graphics } from 'pixi.js';

/** Soft falloff in local coordinates. No per-card offscreen filter or frame-by-frame redraw. */
export function halo(g: Graphics, color: number, x: number, y: number, width: number, height: number, radius: number, spread = 16): void {
    for (let i = spread; i >= 1; i--) {
        const a = 1 - (i - 1) / spread;
        g.roundRect(x - i, y - i, width + 2 * i, height + 2 * i, radius + i).fill({ color, alpha: 0.24 * a * a });
    }
}
