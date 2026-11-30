import { Graphics } from 'pixi.js';

/**
 * Simple vector icons, drawn in WHITE and centered on (0, 0),
 * so a parent (e.g. Button) can tint them.
 */

export function playIcon(size = 24): Graphics {
    const s = size / 2;
    return new Graphics().poly([-s * 0.6, -s, s, 0, -s * 0.6, s]).fill(0xffffff);
}

export function plusIcon(size = 24, thickness = size / 6): Graphics {
    const s = size / 2;
    const t = thickness / 2;
    return new Graphics()
        .roundRect(-s, -t, size, thickness, t)
        .fill(0xffffff)
        .roundRect(-t, -s, thickness, size, t)
        .fill(0xffffff);
}

export function closeIcon(size = 24, thickness = size / 6): Graphics {
    const g = plusIcon(size, thickness);
    g.rotation = Math.PI / 4;
    return g;
}

export function pauseIcon(size = 24): Graphics {
    const s = size / 2;
    const bar = size * 0.3;
    return new Graphics()
        .roundRect(-s * 0.8, -s, bar, size, 2)
        .fill(0xffffff)
        .roundRect(s * 0.8 - bar, -s, bar, size, 2)
        .fill(0xffffff);
}
