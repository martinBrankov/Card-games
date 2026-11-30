import { Container, Graphics, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
import { PressTracker } from './interaction';
import { theme, type ControlState } from './theme';

export interface SliderOptions {
    /** Total width incl. the value label. Default 260. */
    width?: number;
    min?: number;
    max?: number;
    value?: number;
    /** 0 / undefined = continuous. Otherwise the value snaps to min + n·step. */
    step?: number;
    /** Dots for every step (stepped sliders with ≤ 40 steps). Default true. */
    showTicks?: boolean;
    /** Value text on the right. Default true. */
    showValue?: boolean;
    format?: (value: number) => string;
    disabled?: boolean;
    /** While dragging. */
    onChange?: (value: number, slider: Slider) => void;
    /** When the finger / mouse is released. */
    onChangeEnd?: (value: number, slider: Slider) => void;
}

const HEIGHT = 44;
const TRACK_H = 6;
const THUMB_R = 12;
const VALUE_W = 52;

/** Horizontal slider, continuous or stepped. Tap anywhere on the track to jump there. */
export class Slider extends Container {
    onChange?: (value: number, slider: Slider) => void;
    onChangeEnd?: (value: number, slider: Slider) => void;

    readonly min: number;
    readonly max: number;
    readonly step: number;

    private _value: number;
    private _disabled: boolean;
    private dragging = false;
    private readonly w: number;
    private readonly trackX0: number;
    private readonly trackX1: number;
    private readonly showTicks: boolean;
    private readonly format: (v: number) => string;

    private readonly track = new Graphics();
    private readonly thumb = new Graphics();
    private readonly valueText: Text | null;
    private readonly bubble = new Container();
    private readonly bubbleBg = new Graphics();
    private readonly bubbleText: Text;
    private readonly tracker: PressTracker;
    private _state: ControlState = 'normal';

    constructor(options: SliderOptions = {}) {
        super({ label: 'Slider' });
        this.w = options.width ?? 260;
        this.min = options.min ?? 0;
        this.max = options.max ?? 100;
        if (this.max <= this.min) throw new Error('Slider: max must be > min');
        this.step = Math.max(0, options.step ?? 0);
        this._disabled = options.disabled ?? false;
        this.onChange = options.onChange;
        this.onChangeEnd = options.onChangeEnd;

        const decimals = this.step > 0 ? decimalsOf(this.step) : 0;
        this.format = options.format ?? ((v) => v.toFixed(decimals));

        const showValue = options.showValue ?? true;
        this.trackX0 = THUMB_R;
        this.trackX1 = this.w - THUMB_R - (showValue ? VALUE_W : 0);
        const steps = this.step > 0 ? (this.max - this.min) / this.step : Infinity;
        this.showTicks = (options.showTicks ?? true) && steps <= 40;

        this.valueText = showValue
            ? new Text({ text: '', style: { fontFamily: theme.mono, fontSize: 15, fill: theme.text } })
            : null;
        if (this.valueText) {
            this.valueText.anchor.set(1, 0.5);
            this.valueText.position.set(this.w, HEIGHT / 2);
        }

        this.bubbleText = new Text({ text: '', style: { fontFamily: theme.font, fontSize: 14, fontWeight: '700', fill: theme.onAccent } });
        this.bubbleText.anchor.set(0.5);
        this.bubble.addChild(this.bubbleBg, this.bubbleText);
        this.bubble.visible = false;

        this.addChild(this.track, this.thumb, this.bubble);
        if (this.valueText) this.addChild(this.valueText);

        this._value = this.snap(options.value ?? this.min);

        this.hitArea = new Rectangle(0, 0, this.trackX1 + THUMB_R, HEIGHT);
        this.tracker = new PressTracker(this, {
            onChange: () => this.refresh(),
            onDown: (e) => this.startDrag(e),
        });
        this.on('globalpointermove', this.handleMove, this);
        this.on('pointerup', this.endDrag, this);
        this.on('pointerupoutside', this.endDrag, this);

        this.applyInteractivity();
        this.refresh(true);
    }

    /** Height for layout (ignores halos / shadows). */
    get layoutHeight(): number {
        return HEIGHT;
    }

    get value(): number {
        return this._value;
    }

    /** Set from code. Clamped & snapped; does not fire onChange. */
    set value(v: number) {
        this._value = this.snap(v);
        this.refresh(true);
    }

    get disabled(): boolean {
        return this._disabled;
    }

    set disabled(value: boolean) {
        this._disabled = value;
        if (value) this.dragging = false;
        this.applyInteractivity();
        this.refresh(true);
    }

    get state(): ControlState {
        return this._state;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.tracker.destroy();
        super.destroy(options);
    }

    // ------------------------------------------------------------------ input

    private startDrag(e: FederatedPointerEvent): void {
        this.dragging = true;
        this.setFromPointer(e);
    }

    private handleMove(e: FederatedPointerEvent): void {
        if (this.dragging) this.setFromPointer(e);
    }

    private endDrag(): void {
        if (!this.dragging) return;
        this.dragging = false;
        this.refresh(true);
        this.onChangeEnd?.(this._value, this);
    }

    private setFromPointer(e: FederatedPointerEvent): void {
        const x = this.toLocal(e.global).x;
        const t = (x - this.trackX0) / (this.trackX1 - this.trackX0);
        const next = this.snap(this.min + t * (this.max - this.min));
        const changed = next !== this._value;
        this._value = next;
        this.refresh(true);
        if (changed) this.onChange?.(next, this);
    }

    // ------------------------------------------------------------------ helpers

    private snap(v: number): number {
        let x = Math.min(this.max, Math.max(this.min, v));
        if (this.step > 0) {
            x = this.min + Math.round((x - this.min) / this.step) * this.step;
            x = Math.min(this.max, Number(x.toFixed(10)));
        }
        return x;
    }

    private xOf(v: number): number {
        return this.trackX0 + ((v - this.min) / (this.max - this.min)) * (this.trackX1 - this.trackX0);
    }

    private applyInteractivity(): void {
        this.eventMode = this._disabled ? 'none' : 'static';
        this.cursor = this._disabled ? 'default' : 'pointer';
        if (this._disabled) this.tracker?.reset();
    }

    private computeState(): ControlState {
        if (this._disabled) return 'disabled';
        if (this.dragging) return 'pressed';
        return this.tracker.state(false) === 'hover' ? 'hover' : 'normal';
    }

    private refresh(force = false): void {
        const state = this.computeState();
        if (!force && state === this._state) return;
        this._state = state;
        this.draw();
    }

    private draw(): void {
        const disabled = this._state === 'disabled';
        const cy = HEIGHT / 2;
        const tx = this.xOf(this._value);
        const fillColor = disabled ? theme.disabledText : theme.accent;

        // track
        const g = this.track.clear();
        g.roundRect(this.trackX0, cy - TRACK_H / 2, this.trackX1 - this.trackX0, TRACK_H, TRACK_H / 2).fill(
            disabled ? theme.disabledFill : theme.border,
        );
        if (tx > this.trackX0) {
            g.roundRect(this.trackX0, cy - TRACK_H / 2, tx - this.trackX0, TRACK_H, TRACK_H / 2).fill(fillColor);
        }
        if (this.showTicks && this.step > 0) {
            for (let v = this.min; v <= this.max + 1e-9; v += this.step) {
                const x = this.xOf(v);
                const passed = v <= this._value;
                g.circle(x, cy, 2.5).fill({ color: passed ? theme.onAccent : theme.muted, alpha: passed ? 0.45 : 0.8 });
            }
        }

        // thumb
        const t = this.thumb.clear();
        if (this._state === 'hover' || this._state === 'pressed') {
            t.circle(tx, cy, THUMB_R + (this._state === 'pressed' ? 9 : 6)).fill({ color: theme.accent, alpha: 0.22 });
        }
        if (!disabled) t.circle(tx, cy + 2, THUMB_R).fill({ color: 0x000000, alpha: 0.35 });
        const r = this._state === 'pressed' ? THUMB_R + 2 : THUMB_R;
        t.circle(tx, cy, r).fill(disabled ? theme.disabledText : 0xffffff);
        if (!disabled) t.circle(tx, cy, r).stroke({ width: 3, color: theme.accent, alignment: 1 });

        // value
        const label = this.format(this._value);
        if (this.valueText) {
            this.valueText.text = label;
            this.valueText.style.fill = disabled ? theme.disabledText : theme.text;
        }

        // bubble while dragging
        this.bubble.visible = this._state === 'pressed';
        if (this.bubble.visible) {
            this.bubbleText.text = label;
            const bw = Math.max(36, this.bubbleText.width + 16);
            const bh = 26;
            this.bubbleBg
                .clear()
                .roundRect(-bw / 2, -bh / 2, bw, bh, 8)
                .fill(theme.accent)
                .poly([-6, bh / 2 - 1, 6, bh / 2 - 1, 0, bh / 2 + 6])
                .fill(theme.accent);
            this.bubble.position.set(tx, cy - 36);
        }

        this.alpha = disabled ? theme.disabledAlpha + 0.25 : 1;
    }
}

function decimalsOf(n: number): number {
    const s = String(n);
    const i = s.indexOf('.');
    return i === -1 ? 0 : s.length - i - 1;
}
