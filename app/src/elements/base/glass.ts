import { preset, shadow } from '../../../../shared/glassSettings';
import { Container, Graphics } from 'pixi.js';
import type { ControlState } from './theme';
import { glassFilter, glassRadius } from './neutralGlass';

export const ink = parseInt(preset.text.slice(1), 16);
export const etchedShadow = { color: shadow, alpha: 0.85, blur: 1, angle: Math.PI / 2, distance: 1 };
let frost: ReturnType<typeof glassFilter> | undefined;

// Each mask gets its own bounds. Keep text and icons outside the backdrop pass.
export function glassFace(g: Graphics, x: number, y: number, w: number, h: number,
    state: ControlState = 'normal', selected = false) {
    if (w < 2 || h < 2) return;
    if (!g.filters?.length) g.filters = [frost ??= glassFilter()];
    const radius = Math.min(glassRadius, w / 2, h / 2);
    // Encode interaction in the mask only. A white mask is the unmodified lab preset.
    g.roundRect(x, y, w, h, radius).fill(selected ? 0x000000 : state === 'hover' ? 0x999999 : 0xffffff);
    g.alpha = state === 'pressed' ? 0.78 : state === 'disabled' ? 0.85 : 1;
}

/** Reuse independent masks for HUDs that redraw several buttons in one pass. */
export class GlassPanes extends Container {
    private used = 0;
    reset() {
        for (const pane of this.children) pane.visible = false;
        this.used = 0;
    }
    show(x: number, y: number, w: number, h: number, state: ControlState = 'normal') {
        const pane = (this.children[this.used++] as Graphics | undefined) ?? this.addChild(new Graphics());
        pane.visible = true;
        glassFace(pane.clear(), x, y, w, h, state);
    }
}
