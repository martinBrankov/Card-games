import { Container, Text } from 'pixi.js';
import { DEFAULT_THEME as theme } from '../../elements';
import { sizeOf } from '../../elements';

/** Small grey heading for showcase sections. */
export function caption(text: string): Text {
    return new Text({ text, style: { fontFamily: theme.font, fontSize: 13, fill: theme.muted } });
}

function heightOf(c: Container): number {
    return sizeOf(c).height;
}

/** Stack children vertically starting at y = 0. Numbers in the list add extra space. Returns the total height. */
export function column(parent: Container, items: (Container | number)[], gap = 8): number {
    let y = 0;
    for (const item of items) {
        if (typeof item === 'number') {
            y += item;
            continue;
        }
        if (!item.parent) parent.addChild(item);
        item.y = y;
        y += heightOf(item) + gap;
    }
    return y - gap;
}

/**
 * Place `view` horizontally centred (scaled down if wider than the screen) and
 * vertically centred, or from `top` if it doesn't fit.
 */
export function fit(view: Container, w: number, h: number, naturalW: number, naturalH: number, top = 16): void {
    const scale = Math.min(1, (w - 32) / naturalW);
    view.scale.set(scale);
    view.position.set(Math.round((w - naturalW * scale) / 2), Math.round(Math.max(top, (h - naturalH * scale) / 2)));
}
