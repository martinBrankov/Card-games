import { preset, dialogWhite, lightText, effectColors, styles, maskColor, paneAlpha, type Look, type Mode } from '../../../../shared/glassSettings';
import { Container, Graphics, type Text } from 'pixi.js';
import type { ControlState } from './theme';
import { glassFilter } from './neutralGlass';

export const ink = parseInt(preset.text.slice(1), 16);
export function glassText(look = preset) {
    const colors = effectColors(look);
    const { shadowX: x, shadowY: y, shadowBlur: blur } = look;
    return {
        stroke: { color: colors.stroke, width: look.strokeWidth / 10, alpha: look.strokeAlpha / 100, join: 'round' as const },
        dropShadow: look.shadowAlpha ? {
            color: colors.shadow, alpha: look.shadowAlpha / 100, blur,
            angle: Math.atan2(y, x), distance: Math.hypot(x, y),
        } : false as const,
        padding: Math.ceil(look.strokeWidth / 10 + (look.shadowAlpha ? blur * 2 + Math.max(Math.abs(x), Math.abs(y)) : 0)),
    };
}
// Animated HUDs reuse the same Text objects every frame.
const captions = new WeakMap<Text, Look>();
export function styleCaption(label: Text, look?: Look) {
    if (captions.get(label) === look) return;
    if (look) {
        Object.assign(label.style, glassText(look), { fill: look.text });
        captions.set(label, look);
    } else {
        Object.assign(label.style, { stroke: { width: 0, alpha: 0 }, dropShadow: false, padding: 0 });
        captions.delete(label);
    }
}

const popupTone = lightText(preset.text) ? 'smoke' : 'light';
const dialogs = new Map<'light' | 'smoke', ReturnType<typeof glassFilter>>();
export function glassDialog(g: Graphics, x: number, y: number, w: number, h: number, tone: typeof popupTone = popupTone) {
    let filter = dialogs.get(tone);
    if (!filter) {
        const white = tone === 'light' ? dialogWhite : preset.white * .6;
        filter = glassFilter({ ...preset, white }, tone);
        dialogs.set(tone, filter);
    }
    if (g.filters?.[0] !== filter) g.filters = [filter];
    g.clear().roundRect(x, y, w, h, Math.min(preset.radius, w / 2, h / 2)).fill(0xffffff);
}

const filters = new Map<Look, ReturnType<typeof glassFilter>>();

// Each mask gets its own bounds. Keep text and icons outside the backdrop pass.
export function glassFace(g: Graphics, x: number, y: number, w: number, h: number,
    state: ControlState = 'normal', mode: Mode = 'active') {
    const look = styles[mode][state];
    if (w < 2 || h < 2) return look;
    let filter = filters.get(look);
    if (!filter) {
        filter = glassFilter(look, undefined, state);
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
    showDialog(x: number, y: number, w: number, h: number) {
        const pane = this.next();
        pane.alpha = 1;
        glassDialog(pane, x, y, w, h, 'smoke');
    }
    private next() {
        const pane = (this.children[this.used++] as Graphics | undefined) ?? this.addChild(new Graphics());
        pane.visible = true;
        return pane;
    }
    show(x: number, y: number, w: number, h: number, state: ControlState = 'normal') {
        glassFace(this.next().clear(), x, y, w, h, state);
    }
}
