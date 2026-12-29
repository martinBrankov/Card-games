import { roundPixelsBit, roundPixelsBitGl, Text, type Container } from 'pixi.js';

/** A text whose part is growing is redrawn in steps of this density, not on every look. */
const STEP = 0.25;
/** So many looks at the same size in a row: the part has stopped, the text gets exactly the pixels it covers. */
const STILL = 3;
/** The largest side of a text's picture, in pixels: every phone can hold it. */
const MAX_SIDE = 4096;
/** A window of frames whose median is slower than this (ms) counts as slow. */
const SLOW_FRAME = 25;
const WINDOW = 60;
/** So many slow windows in a row: the loading of a game alone is not a slow device. */
const SLOW_WINDOWS = 3;

/** The density each text was needed at when it was last looked at, and for how many looks. */
const seen = new WeakMap<Text, { needed: number; looks: number }>();

/**
 * Pixi's `roundPixels` rounds each corner of a picture by itself. A centred text often stands at exactly half a pixel,
 * where the rounding error sends one corner up and the other down and stretches the letters. Moves the border off the
 * half, so both corners go the same way. Call it before a renderer is made (it is part of the shaders).
 */
export function steadyRounding(): void {
    for (const bit of [roundPixelsBit, roundPixelsBitGl]) {
        bit.vertex.header = bit.vertex.header.replace('* targetSize) + 0.5)', '* targetSize) + 0.49)');
    }
}

/**
 * Pixi draws a text once, at the density of the renderer, and then shows that picture wherever its parents put it:
 * scaled (`FrameLayout`) or between two pixels (a centred label) the letters are smeared. Gives every visible text
 * under `root` one picture pixel per screen pixel, on whole pixels (a tilted text only the first).
 */
export function sharpenTexts(root: Container, density: number, scale = 1, tilted = false): void {
    if (!root.visible || root.alpha === 0) return;
    const shown = scale * Math.max(Math.abs(root.scale.x), Math.abs(root.scale.y));
    const tilt = tilted || root.rotation !== 0;
    if (root instanceof Text) {
        sharpen(root, density, shown * density);
        snap(root, !tilt);
    }
    for (const child of root.children) sharpenTexts(child as Container, density, shown, tilt);
}

function sharpen(text: Text, density: number, needed: number): void {
    if (!text.text || needed <= 0) return;
    const last = seen.get(text);
    const looks = last && Math.abs(last.needed - needed) < 0.001 ? last.looks + 1 : 1;
    seen.set(text, { needed, looks });
    const now = text.resolution ?? density;
    const still = looks >= STILL;
    if (Math.abs(needed - now) < 0.001 || (!still && needed <= now * 1.01)) return;
    const { width, height } = text.bounds;
    const wanted = Math.min(still ? needed : Math.ceil(needed / STEP) * STEP, MAX_SIDE / Math.max(1, width, height));
    if (Math.abs(wanted - now) > 0.001) text.resolution = wanted;
}

/** Pixi copies `roundPixels` when a text is drawn for the first time: tell the copy too and draw it again. */
function snap(text: Text, whole: boolean): void {
    if (text.roundPixels === whole) return;
    text.roundPixels = whole;
    const drawn = (text as unknown as { _gpuData: Record<string, { roundPixels: 0 | 1 } | null> })._gpuData;
    for (const copy of Object.values(drawn)) if (copy) copy.roundPixels = whole ? 1 : 0;
    text.onViewUpdate(); // a text that stands still would keep its old corners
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
