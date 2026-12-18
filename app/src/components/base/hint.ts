import { hintAlpha, hintStops } from './hintTiming';
import { type Container, FillGradient, Graphics } from 'pixi.js';

let shade: FillGradient | undefined;

/** A soft dark patch with transparent edges, sized to the actual caption. */
export function shadeHint(g: Graphics, x: number, y: number, width: number, height: number) {
    shade ??= new FillGradient({
        type: 'radial', textureSpace: 'local',
        center: { x: 0.5, y: 0.5 }, outerCenter: { x: 0.5, y: 0.5 },
        innerRadius: 0, outerRadius: 0.5,
        colorStops: hintStops,
    });
    const rx = width * 0.91 + 22, ry = height * 1.45 + 17;
    g.clear().rect(x - rx, y - ry, rx * 2, ry * 2).fill(shade);
}

/** Fades the hint in, holds it and fades it out; `done` runs once it is gone (not when another hint replaces it). */
export function fadeHint(target: Container, duration = 5200, done?: () => void) {
    let start: number | undefined;
    target.alpha = 1;
    target.onRender = () => {
        const now = performance.now();
        start ??= now;
        target.alpha = hintAlpha(now - start, duration);
        if (now - start < duration) return;
        target.onRender = null;
        done?.();
    };
}
