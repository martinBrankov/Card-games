import { Container, Graphics, Text } from 'pixi.js';
import { theme } from './theme';
import { ease, tween } from '../utils/tween';

export interface BadgeOptions {
    value?: number | string;
    /** Background color. Default red. */
    color?: number;
    textColor?: number;
    /** Hide when the value is 0 / empty. Default true. */
    hideZero?: boolean;
    /** Numbers above this show as "max+". Default 99. */
    max?: number;
    /** Height. Default 22. */
    size?: number;
}

/** Small pill with a number or short text (unread count, card count…). Origin = center. Pops on change. */
export class Badge extends Container {
    private _value: number | string;
    private readonly bg = new Graphics();
    private readonly text: Text;
    private readonly color: number;
    private readonly hideZero: boolean;
    private readonly max: number;
    private readonly h: number;

    constructor(options: BadgeOptions = {}) {
        super({ label: 'Badge' });
        this._value = options.value ?? 0;
        this.color = options.color ?? 0xe5484d;
        this.hideZero = options.hideZero ?? true;
        this.max = options.max ?? 99;
        this.h = options.size ?? 22;
        this.text = new Text({
            text: '',
            style: { fontFamily: theme.font, fontWeight: '700', fontSize: Math.round(this.h * 0.6), fill: options.textColor ?? 0xffffff },
        });
        this.text.anchor.set(0.5);
        this.addChild(this.bg, this.text);
        this.draw();
    }

    get value(): number | string {
        return this._value;
    }

    set value(v: number | string) {
        if (v === this._value) return;
        this._value = v;
        this.draw();
        if (this.visible) {
            this.scale.set(1.35);
            tween(this.scale, { x: 1, y: 1 }, 220, ease.outBack);
        }
    }

    private draw(): void {
        const v = this._value;
        const label = typeof v === 'number' && v > this.max ? `${this.max}+` : String(v);
        this.visible = !(this.hideZero && (v === 0 || v === ''));
        this.text.text = label;
        const w = Math.max(this.h, this.text.width + this.h * 0.6);
        this.bg
            .clear()
            .roundRect(-w / 2, -this.h / 2, w, this.h, this.h / 2)
            .fill(this.color)
            .stroke({ width: 2, color: theme.bg, alignment: 0 });
    }
}
