import { Text, type Container } from 'pixi.js';

/** A text is redrawn in steps of this density, so a growing part doesn't redraw it on every frame. */
const STEP = 0.25;
/** The largest side of a text's picture, in pixels: every phone can hold it. */
const MAX_SIDE = 4096;
/** A window of frames whose median is slower than this (ms) counts as slow. */
const SLOW_FRAME = 25;
const WINDOW = 60;
/** So many slow windows in a row: the loading of a game alone is not a slow device. */
const SLOW_WINDOWS = 3;

/**
 * Pixi draws a text once, at the density of the renderer, and stretches that picture when a parent is scaled up –
 * and a game scales its parts to the screen (`FrameLayout`), so its letters were blurred. Redraws every visible text
 * under `root` that is shown larger than its picture. Never lowers a density: a part that shrinks stays sharp.
 */
export function sharpenTexts(root: Container, density: number, scale = 1): void {
    if (!root.visible || root.alpha === 0) return;
    const shown = scale * Math.max(Math.abs(root.scale.x), Math.abs(root.scale.y));
    if (root instanceof Text) sharpen(root, density, shown * density);
    for (const child of root.children) sharpenTexts(child as Container, density, shown);
}

function sharpen(text: Text, density: number, needed: number): void {
    const now = text.resolution ?? density;
    if (!text.text || needed <= now * 1.01) return;
    const { width, height } = text.bounds;
    const wanted = Math.min(Math.ceil(needed / STEP) * STEP, MAX_SIDE / Math.max(1, width, height));
    if (wanted > now) text.resolution = wanted;
}

/** Tells from the frame times whether the device is too slow for the density it draws at. */
export class FrameWatch {
    private frames: number[] = [];
    private slow = 0;

    /** Adds the time of a frame, ms. True once the device has been slow for several windows in a row. */
    add(ms: number): boolean {
        this.frames.push(ms);
        if (this.frames.length < WINDOW) return false;
        const median = this.frames.sort((a, b) => a - b)[WINDOW / 2];
        this.frames = [];
        this.slow = median > SLOW_FRAME ? this.slow + 1 : 0;
        return this.slow >= SLOW_WINDOWS;
    }
}
