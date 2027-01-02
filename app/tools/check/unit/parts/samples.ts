import { Container, Graphics, Text } from 'pixi.js';
import type { Built } from './types';

/** One shown instance of a part, with a caption above it. */
export interface Sample {
    caption: string;
    part: Container;
}

const PAD = 20;
const CAPTION_GAP = 6;
const SAMPLE_GAP = 18;
const MIN_WIDTH = 300;
const CAPTION_STYLE = { fontFamily: 'system-ui, sans-serif', fontSize: 11, fill: 0x8b96a3 };
/** Captions stay sharp when zoomed in. */
const CAPTION_RESOLUTION = 3;

/**
 * Lays samples out in a column, each centered under its caption, and measures the frame.
 * Parts have different origins (top-left, center…), so they are placed by their bounds.
 */
export function column(samples: Sample[], minWidth = MIN_WIDTH): Built {
    const view = new Container({ label: 'samples' });
    const sizes = samples.map((s) => s.part.getLocalBounds());
    const width = Math.ceil(Math.max(minWidth, ...sizes.map((b) => b.width + PAD * 2)));
    let y = PAD;
    samples.forEach((sample, i) => {
        if (sample.caption) {
            const caption = new Text({ text: sample.caption, style: CAPTION_STYLE, resolution: CAPTION_RESOLUTION });
            caption.position.set(PAD, y);
            view.addChild(caption);
            y += caption.height + CAPTION_GAP;
        }
        const b = sizes[i];
        sample.part.position.set(Math.round((width - b.width) / 2 - b.x), Math.round(y - b.y));
        view.addChild(sample.part);
        y += b.height + SAMPLE_GAP;
    });
    return { view, width, height: Math.ceil(y - SAMPLE_GAP + PAD) };
}

/** A row of parts as one sample (e.g. three buttons side by side). */
export function row(parts: Container[], gap = 12): Container {
    const box = new Container({ label: 'row' });
    let x = 0;
    for (const part of parts) {
        const b = part.getLocalBounds();
        part.position.set(Math.round(x - b.x), Math.round(-b.y));
        box.addChild(part);
        x += b.width + gap;
    }
    return box;
}

/**
 * Gives a part a fixed size for layout, for parts whose bounds change while they animate
 * (a banner that pops in, a talon that deals). `originX/Y` = where the part's origin sits in the box (0–1).
 */
export function fixed(part: Container, width: number, height: number, originX = 0, originY = 0): Container {
    const box = new Container({ label: 'box' });
    const area = new Graphics().rect(0, 0, width, height).fill({ color: 0x000000, alpha: 0.001 });
    part.position.set(width * originX, height * originY);
    box.addChild(area, part);
    return box;
}
