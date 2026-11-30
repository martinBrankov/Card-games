import { Container, Graphics, Text, type FederatedPointerEvent } from 'pixi.js';
import { Button } from './button/Button';
import { theme } from './theme';
import { minusIcon, plusIcon } from './icons';

export interface StepperOptions {
    value?: number;
    min?: number;
    max?: number;
    step?: number;
    /** Width of the value field between the buttons. Default 80. */
    valueWidth?: number;
    format?: (v: number) => string;
    disabled?: boolean;
    onChange?: (value: number, stepper: Stepper) => void;
}

const BTN = 44;

/** [−] value [+]. Hold a button to repeat. Buttons disable at min / max. */
export class Stepper extends Container {
    onChange?: (value: number, stepper: Stepper) => void;

    readonly min: number;
    readonly max: number;
    readonly step: number;
    private _value: number;
    private _disabled: boolean;
    private readonly format: (v: number) => string;
    private readonly minus: Button;
    private readonly plus: Button;
    private readonly field = new Graphics();
    private readonly text: Text;
    private readonly valueW: number;
    private repeatTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(options: StepperOptions = {}) {
        super({ label: 'Stepper' });
        this.min = options.min ?? 0;
        this.max = options.max ?? 100;
        this.step = options.step ?? 1;
        this._value = this.clamp(options.value ?? this.min);
        this._disabled = options.disabled ?? false;
        this.format = options.format ?? ((v) => String(v));
        this.onChange = options.onChange;
        this.valueW = options.valueWidth ?? 80;

        this.minus = new Button({ width: BTN, height: BTN, variant: 'secondary', content: minusIcon(16) });
        this.plus = new Button({ width: BTN, height: BTN, variant: 'secondary', content: plusIcon(16) });
        this.minus.label = 'Stepper:minus';
        this.plus.label = 'Stepper:plus';
        this.text = new Text({ text: '', style: { fontFamily: theme.font, fontSize: 20, fontWeight: '700', fill: theme.text } });
        this.text.anchor.set(0.5);

        this.field.x = BTN + 6;
        this.text.position.set(BTN + 6 + this.valueW / 2, BTN / 2);
        this.plus.x = BTN + 6 + this.valueW + 6;
        this.addChild(this.field, this.text, this.minus, this.plus);

        this.bindRepeat(this.minus, -1);
        this.bindRepeat(this.plus, +1);
        this.update();
    }

    get layoutWidth(): number {
        return BTN * 2 + 12 + this.valueW;
    }

    get layoutHeight(): number {
        return BTN;
    }

    get value(): number {
        return this._value;
    }

    /** Set from code (no onChange). */
    set value(v: number) {
        this._value = this.clamp(v);
        this.update();
    }

    get disabled(): boolean {
        return this._disabled;
    }

    set disabled(v: boolean) {
        this._disabled = v;
        this.update();
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.stopRepeat();
        super.destroy(options);
    }

    private bindRepeat(button: Button, dir: 1 | -1): void {
        button.on('pointerdown', (e: FederatedPointerEvent) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            this.nudge(dir);
            this.stopRepeat();
            const repeat = (delay: number) => {
                this.repeatTimer = setTimeout(() => {
                    if (this.nudge(dir)) repeat(70);
                }, delay);
            };
            repeat(450);
        });
        for (const ev of ['pointerup', 'pointerupoutside', 'pointerout'] as const) button.on(ev, () => this.stopRepeat());
    }

    private nudge(dir: 1 | -1): boolean {
        if (this._disabled) return false;
        const next = this.clamp(this._value + dir * this.step);
        if (next === this._value) return false;
        this._value = next;
        this.update();
        this.onChange?.(next, this);
        return true;
    }

    private stopRepeat(): void {
        if (this.repeatTimer) clearTimeout(this.repeatTimer);
        this.repeatTimer = null;
    }

    private clamp(v: number): number {
        const snapped = this.min + Math.round((v - this.min) / this.step) * this.step;
        return Math.min(this.max, Math.max(this.min, Number(snapped.toFixed(10))));
    }

    private update(): void {
        this.minus.disabled = this._disabled || this._value <= this.min;
        this.plus.disabled = this._disabled || this._value >= this.max;
        if (this.minus.disabled || this.plus.disabled) this.stopRepeat();
        this.text.text = this.format(this._value);
        this.text.style.fill = this._disabled ? theme.disabledText : theme.text;
        this.field
            .clear()
            .roundRect(0, 0, this.valueW, BTN, 10)
            .fill(this._disabled ? 0x141b23 : theme.panel)
            .stroke({ width: 1.5, color: this._disabled ? theme.disabledFill : theme.border, alignment: 1 });
    }
}
