import { Graphics, Sprite, Text } from 'pixi.js';
import { Element, type Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { ease, tween } from './base/tween';

export interface BadgeConfig {
    value: number | string;
    /** Background; null = red. */
    color: number | null;
    textColor: number;
    /** Hide when 0 / empty. */
    hideZero: boolean;
    /** Numbers above this show as "max+". */
    max: number;
    /** Height in px. */
    size: number;
    /** A round picture behind the number (asset alias) instead of the coloured pill; a missing one → the pill. */
    image: string | null;
}

export interface BadgeCommands {
    setValue: number | string;
}

export type BadgeOutput = object;

const DEFAULTS: BadgeConfig = { value: 0, color: null, textColor: 0xffffff, hideZero: true, max: 99, size: 22, image: null };

/** Small pill with a number or short text (unread count, cards left…). Origin = center. */
export class Badge extends Element<BadgeConfig, BadgeCommands, BadgeOutput> {
    private readonly bg = new Graphics();
    private readonly picture = new Sprite();
    private readonly text = new Text({ text: '' });

    constructor(settings?: Settings<BadgeConfig>, context?: ElementContext) {
        super('Badge', DEFAULTS, settings, context);
        this.text.anchor.set(0.5);
        this.picture.anchor.set(0.5);
        this.addChild(this.bg, this.picture, this.text);
        this.onCommand('setValue', (v) => this.setValue(v));
        this.render();
    }

    get value(): number | string {
        return this.config.value;
    }

    private setValue(v: number | string): void {
        if (v === this.config.value) return;
        this.configure({ value: v });
        if (this.visible) this.pop();
    }

    private pop(): void {
        this.scale.set(1.35);
        tween(this.scale, { x: 1, y: 1 }, 220, ease.outBack);
    }

    protected render(): void {
        const { value, max, hideZero, size, color, textColor } = this.config;
        const label = typeof value === 'number' && value > max ? `${max}+` : String(value);
        this.visible = !(hideZero && (value === 0 || value === ''));
        this.text.style = { fontFamily: this.context.theme.font, fontWeight: '700', fontSize: Math.round(size * 0.6), fill: textColor };
        this.text.text = label;
        const w = Math.max(size, this.text.width + size * 0.6);
        const texture = this.config.image ? this.context.assets.texture(this.config.image) : null;
        this.picture.visible = Boolean(texture);
        this.bg.clear();
        if (texture) {
            // a round picture: as wide as the text needs, a little bigger than the pill so its rim frames the number
            this.picture.texture = texture;
            this.picture.setSize(w * 1.18, size * 1.18);
            return;
        }
        this.bg
            .roundRect(-w / 2, -size / 2, w, size, size / 2)
            .fill(color ?? 0xe5484d)
            .stroke({ width: 2, color: this.context.theme.bg, alignment: 0 });
    }
}
