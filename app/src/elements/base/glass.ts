import { preset, shadow, styles, maskColor, paneAlpha, type Look, type Mode } from '../../../../shared/glassSettings';
import { Container, Graphics } from 'pixi.js';
import type { ControlState } from './theme';
import { glassFilter } from './neutralGlass';

export const ink = parseInt(preset.text.slice(1), 16);
export const etchedShadow = { color: shadow, alpha: 0.85, blur: 1, angle: Math.PI / 2, distance: 1 };
const filters = new Map<Look, ReturnType<typeof glassFilter>>();

// Each mask gets its own bounds. Keep text and icons outside the backdrop pass.
export function glassFace(g: Graphics, x: number, y: number, w: number, h: number,
    state: ControlState = 'normal', mode: Mode = 'active') {
    const look = styles[mode][state];
    if (w < 2 || h < 2) return look;
    let filter = filters.get(look);
    if (!filter) {
        filter = glassFilter(look);
        filters.set(look, filter);
    }
    if (g.filters?.[0] !== filter) g.filters = [filter];
    const radius = Math.min(look.radius, w / 2, h / 2);
    g.roundRect(x, y, w, h, radius).fill(maskColor(look));
    g.alpha = paneAlpha(state) * look.opacity / 100;
    return look;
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
