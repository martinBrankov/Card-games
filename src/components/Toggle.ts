import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { PressTracker } from './interaction';
import { theme, type ControlState } from './theme';
import { ease, tween, type TweenHandle } from '../utils/tween';

export interface ToggleOptions {
    value?: boolean;
    /** Text left of the switch. */
    label?: string;
    /** Total width when a label is given (label left, switch right). Default: label width + gap + switch. */
    width?: number;
    disabled?: boolean;
    onChange?: (value: boolean, toggle: Toggle) => void;
}

const TRACK_W = 52;
const TRACK_H = 30;
const KNOB_R = 12;
const GAP = 14;

/** On/off switch. Tap anywhere on the row (label included) to flip it. */
export class Toggle extends Container {
    onChange?: (value: boolean, toggle: Toggle) => void;

    private _value: boolean;
    private _disabled: boolean;
    private _state: ControlState = 'normal';
    /** 0 = off, 1 = on – animated. */
    private readonly anim = { t: 0 };
    private animHandle: TweenHandle | null = null;

    private readonly labelText: Text | null;
    private readonly track = new Graphics();
    private readonly knob = new Graphics();
    private readonly trackX: number;
    private readonly h: number;
    private readonly tracker: PressTracker;

    constructor(options: ToggleOptions = {}) {
        super({ label: `Toggle${options.label ? ':' + options.label : ''}` });
        this._value = options.value ?? false;
        this._disabled = options.disabled ?? false;
        this.onChange = options.onChange;
        this.anim.t = this._value ? 1 : 0;
        this.h = Math.max(theme.touch, TRACK_H);

        this.labelText = options.label
            ? new Text({ text: options.label, style: { fontFamily: theme.font, fontSize: 17, fill: theme.text } })
            : null;

        let width = TRACK_W;
        if (this.labelText) {
            width = options.width ?? Math.ceil(this.labelText.width) + GAP + TRACK_W;
            this.labelText.anchor.set(0, 0.5);
            this.labelText.position.set(0, this.h / 2);
            this.addChild(this.labelText);
        }
        this.trackX = width - TRACK_W;
        this.addChild(this.track, this.knob);

        this.hitArea = new Rectangle(0, 0, width, this.h);
        this.tracker = new PressTracker(this, {
            onChange: () => this.refresh(),
            onRelease: (inside) => inside && this.flip(),
        });

        this.applyInteractivity();
        this.refresh(true);
    }

    /** Height for layout (ignores halos / shadows). */
    get layoutHeight(): number {
        return this.h;
    }

    get value(): boolean {
        return this._value;
    }

    /** Set from code (animated, no onChange). */
    set value(v: boolean) {
        if (v === this._value) return;
        this._value = v;
        this.animate();
    }

    get disabled(): boolean {
        return this._disabled;
    }

    set disabled(v: boolean) {
        this._disabled = v;
        this.applyInteractivity();
        this.refresh(true);
    }

    get state(): ControlState {
        return this._state;
    }

    /** Flip like a tap would (fires onChange). */
    flip(): void {
        if (this._disabled) return;
        this._value = !this._value;
        this.animate();
        this.onChange?.(this._value, this);
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.animHandle?.stop();
        this.tracker.destroy();
        super.destroy(options);
    }

    private animate(): void {
        this.animHandle?.stop();
        this.animHandle = tween(this.anim, { t: this._value ? 1 : 0 }, 160, ease.outQuad, () => this.draw());
    }

    private applyInteractivity(): void {
        this.eventMode = this._disabled ? 'none' : 'static';
        this.cursor = this._disabled ? 'default' : 'pointer';
        if (this._disabled) this.tracker?.reset();
    }

    private refresh(force = false): void {
        const s = this.tracker.state(this._disabled);
        if (!force && s === this._state) return;
        this._state = s;
        this.draw();
    }

    private draw(): void {
        const disabled = this._state === 'disabled';
        const t = this.anim.t;
        const y = (this.h - TRACK_H) / 2;

        const offColor = this._state === 'hover' ? theme.borderHover : theme.border;
        const onColor = this._state === 'hover' ? theme.accentHover : this._state === 'pressed' ? theme.accentPressed : theme.accent;
        const trackColor = disabled ? mix(theme.disabledFill, 0x6b5526, t) : mix(offColor, onColor, t);

        this.track.clear().roundRect(this.trackX, y, TRACK_W, TRACK_H, TRACK_H / 2).fill(trackColor);

        const pad = (TRACK_H - KNOB_R * 2) / 2;
        const x0 = this.trackX + pad + KNOB_R;
        const x1 = this.trackX + TRACK_W - pad - KNOB_R;
        const kx = x0 + (x1 - x0) * t;
        const ky = this.h / 2;
        const pressed = this._state === 'pressed';

        const k = this.knob.clear();
        if (!disabled) k.circle(kx, ky + 1.5, KNOB_R).fill({ color: 0x000000, alpha: 0.3 });
        // pressed: knob stretches a bit, like iOS
        const stretch = pressed ? 4 : 0;
        k.roundRect(kx - KNOB_R - (t > 0.5 ? stretch : 0), ky - KNOB_R, KNOB_R * 2 + stretch, KNOB_R * 2, KNOB_R).fill(
            disabled ? theme.disabledText : 0xffffff,
        );

        if (this.labelText) this.labelText.style.fill = disabled ? theme.disabledText : theme.text;
        this.alpha = disabled ? theme.disabledAlpha + 0.25 : 1;
    }
}

function mix(a: number, b: number, t: number): number {
    const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
    const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    const r = Math.round(ar + (br - ar) * t);
    const g = Math.round(ag + (bg - ag) * t);
    const bl = Math.round(ab + (bb - ab) * t);
    return (r << 16) | (g << 8) | bl;
}
