import { hintAlpha } from './hintTiming';
import { type Container, FillGradient, Graphics } from 'pixi.js';

let shade: FillGradient | undefined;

/** A soft dark patch with transparent edges, sized to the actual caption. */
export function shadeHint(g: Graphics, x: number, y: number, width: number, height: number) {
    shade ??= new FillGradient({
        type: 'radial', textureSpace: 'local',
        center: { x: 0.5, y: 0.5 }, outerCenter: { x: 0.5, y: 0.5 },
        innerRadius: 0, outerRadius: 0.5,
        colorStops: [
            { offset: 0, color: 'rgba(0,0,0,0.86)' },
            { offset: 0.62, color: 'rgba(0,0,0,0.72)' },
            { offset: 1, color: 'rgba(0,0,0,0)' },
        ],
    });
    const rx = width * 0.72 + 16, ry = height * 1.05 + 9;
    g.clear().rect(x - rx, y - ry, rx * 2, ry * 2).fill(shade);
}

export function fadeHint(target: Container, duration = 5200) {
    let start: number | undefined;
    target.alpha = 1;
    target.onRender = () => {
        const now = performance.now();
        start ??= now;
        target.alpha = hintAlpha(now - start, duration);
        if (now - start >= duration) target.onRender = null;
    };
}
