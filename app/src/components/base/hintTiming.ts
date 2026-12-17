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
        c.scale(width * 0.72 + 10, radius);
        const shade = c.createRadialGradient(0, 0, 0, 0, 0, 1);
        shade.addColorStop(0, '#000d');
        shade.addColorStop(0.65, '#000b');
        shade.addColorStop(1, '#0000');
        c.fillStyle = shade;
        c.fillRect(-1, -1, 2, 2);
        c.restore();
        paint();
        c.restore();
    }
}
