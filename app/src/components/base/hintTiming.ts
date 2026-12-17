/** Shared by Canvas and Pixi. Keep contrast under the letters and taper the outer shadow gradually. */
export const hintStops = [
    { offset: 0, color: 'rgba(0,0,0,0.56)' },
    { offset: 0.30, color: 'rgba(0,0,0,0.51)' },
    { offset: 0.52, color: 'rgba(0,0,0,0.39)' },
    { offset: 0.70, color: 'rgba(0,0,0,0.16)' },
    { offset: 0.86, color: 'rgba(0,0,0,0.03)' },
    { offset: 1, color: 'rgba(0,0,0,0)' },
];

export function hintAlpha(elapsed: number, duration = 5200) {
    return Math.max(0, Math.min(1, elapsed / 250, (duration - elapsed) / 450));
}

/** Canvas games keep an independent clock for each line of help. */
export class CanvasHint {
    private previous = '';
    private since = 0;
    animating = false;

    draw(c: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, paint: () => void, radius = 26) {
        const now = performance.now();
        if (text !== this.previous) {
            this.previous = text;
            this.since = now;
        }
        const elapsed = now - this.since;
        this.animating = !!text && elapsed < 5200;
        if (!this.animating) return;
        c.save();
        c.globalAlpha *= hintAlpha(elapsed);
        c.save();
        c.translate(x, y);
        c.scale(width * 0.91 + 16, radius * 1.55);
        const shade = c.createRadialGradient(0, 0, 0, 0, 0, 1);
        for (const { offset, color } of hintStops) shade.addColorStop(offset, color);
        c.fillStyle = shade;
        c.fillRect(-1, -1, 2, 2);
        c.restore();
        paint();
        c.restore();
    }
}
