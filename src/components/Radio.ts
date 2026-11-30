import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { PressTracker } from './interaction';
import { theme, type ControlState } from './theme';

export interface RadioButtonOptions {
    label: string;
    selected?: boolean;
    disabled?: boolean;
    /** Fired on tap (only when not already selected). */
    onSelect?: (radio: RadioButton) => void;
}

const R = 11;
const GAP = 10;

/** One radio option. Usually used through {@link RadioGroup}. */
export class RadioButton extends Container {
    onSelect?: (radio: RadioButton) => void;

    private _selected: boolean;
    private _disabled: boolean;
    private _state: ControlState = 'normal';
    private readonly circle = new Graphics();
    private readonly text: Text;
    private readonly tracker: PressTracker;
    readonly rowWidth: number;
    readonly rowHeight = theme.touch;

    constructor(options: RadioButtonOptions) {
        super({ label: `Radio:${options.label}` });
        this._selected = options.selected ?? false;
        this._disabled = options.disabled ?? false;
        this.onSelect = options.onSelect;

        this.text = new Text({ text: options.label, style: { fontFamily: theme.font, fontSize: 17, fill: theme.text } });
        this.text.anchor.set(0, 0.5);
        this.text.position.set(R * 2 + GAP, this.rowHeight / 2);
        this.addChild(this.circle, this.text);

        this.rowWidth = Math.ceil(R * 2 + GAP + this.text.width + 4);
        this.hitArea = new Rectangle(-6, 0, this.rowWidth + 12, this.rowHeight);

        this.tracker = new PressTracker(this, {
            onChange: () => this.refresh(),
            onRelease: (inside) => {
                if (inside && !this._selected && !this._disabled) this.onSelect?.(this);
            },
        });
        this.applyInteractivity();
        this.refresh(true);
    }

    get selected(): boolean {
        return this._selected;
    }

    set selected(v: boolean) {
        if (v === this._selected) return;
        this._selected = v;
        this.refresh(true);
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

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.tracker.destroy();
        super.destroy(options);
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
        const s = this._state;
        const disabled = s === 'disabled';
        const cx = R;
        const cy = this.rowHeight / 2;
        const g = this.circle.clear();

        if (s === 'hover' || s === 'pressed') {
            g.circle(cx, cy, R + (s === 'pressed' ? 9 : 7)).fill({ color: theme.accent, alpha: s === 'pressed' ? 0.25 : 0.14 });
        }

        const ring = disabled ? theme.disabledText : this._selected || s !== 'normal' ? theme.accent : theme.muted;
        g.circle(cx, cy, R).fill(theme.panel).stroke({ width: 2.5, color: ring, alignment: 1 });

        if (this._selected) {
            g.circle(cx, cy, s === 'pressed' ? R - 6 : R - 5).fill(disabled ? theme.disabledText : theme.accent);
        }

        this.text.style.fill = disabled ? theme.disabledText : theme.text;
        this.alpha = disabled ? theme.disabledAlpha + 0.25 : 1;
    }
}

export interface RadioOption<V> {
    value: V;
    label: string;
    disabled?: boolean;
}

export interface RadioGroupOptions<V> {
    options: RadioOption<V>[];
    value?: V;
    direction?: 'vertical' | 'horizontal';
    /** Space between options. Default 4 vertical / 24 horizontal. */
    gap?: number;
    disabled?: boolean;
    onChange?: (value: V, group: RadioGroup<V>) => void;
}

/** A set of radio buttons where exactly one is selected. */
export class RadioGroup<V = string> extends Container {
    onChange?: (value: V, group: RadioGroup<V>) => void;

    readonly radios: RadioButton[] = [];
    private readonly opts: RadioOption<V>[];
    private _value: V | undefined;
    private _disabled: boolean;

    constructor(options: RadioGroupOptions<V>) {
        super({ label: 'RadioGroup' });
        this.opts = options.options;
        this._value = options.value;
        this._disabled = options.disabled ?? false;
        this.onChange = options.onChange;

        const vertical = (options.direction ?? 'vertical') === 'vertical';
        const gap = options.gap ?? (vertical ? 4 : 24);
        let x = 0;
        let y = 0;

        for (const opt of this.opts) {
            const radio = new RadioButton({
                label: opt.label,
                selected: opt.value === this._value,
                disabled: this._disabled || opt.disabled,
                onSelect: () => this.select(opt.value, true),
            });
            radio.position.set(x, y);
            if (vertical) y += radio.rowHeight + gap;
            else x += radio.rowWidth + gap;
            this.radios.push(radio);
            this.addChild(radio);
        }
    }

    /** Height for layout (rows incl. touch area, without hover halos). */
    get layoutHeight(): number {
        const last = this.radios[this.radios.length - 1];
        return last ? last.y + last.rowHeight : 0;
    }

    get value(): V | undefined {
        return this._value;
    }

    /** Select from code (no onChange). */
    set value(v: V | undefined) {
        this.select(v, false);
    }

    get disabled(): boolean {
        return this._disabled;
    }

    set disabled(v: boolean) {
        this._disabled = v;
        this.radios.forEach((r, i) => (r.disabled = v || !!this.opts[i].disabled));
    }

    private select(v: V | undefined, user: boolean): void {
        if (v === this._value) return;
        this._value = v;
        this.radios.forEach((r, i) => (r.selected = this.opts[i].value === v));
        if (user && v !== undefined) this.onChange?.(v, this);
    }
}
