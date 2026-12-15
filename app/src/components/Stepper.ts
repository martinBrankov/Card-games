import { Button, type ButtonAssets, type DeepPartial, Label, Panel, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface StepperConfig {
    value: number;
    min: number;
    max: number;
    step: number;
    /** Width of the number field between the buttons. */
    valueWidth: number;
    /** Text for a value, e.g. v => `${v} лв`. */
    format: (value: number) => string;
    disabled: boolean;
    pictures?: { minus: DeepPartial<ButtonAssets>; plus: DeepPartial<ButtonAssets> };
    /** Icons of the buttons (built-in name / asset). */
    assets: { minus: string; plus: string };
}

export interface StepperCommands {
    setValue: number;
    /** New min / max; the value is clamped into them. */
    setLimits: { min?: number; max?: number };
    setDisabled: boolean;
}

export interface StepperOutput {
    change: number;
}

const DEFAULTS: StepperConfig = {
    value: 0,
    min: 0,
    max: 100,
    step: 1,
    valueWidth: 80,
    format: (v) => String(v),
    disabled: false,
    assets: { minus: 'minus', plus: 'plus' },
};

const SIZE = 44;
const GAP = 6;
const FIRST_REPEAT_MS = 450;
const REPEAT_MS = 70;

/** [−] value [+]. Hold a button to repeat. Buttons disable themselves at min / max. */
export class Stepper extends Component<StepperConfig, StepperCommands, StepperOutput> {
    private value: number;
    private disabled: boolean;
    private repeatTimer: ReturnType<typeof setTimeout> | null = null;

    private readonly minus: Button;
    private readonly plus: Button;
    private readonly field: Panel;
    private readonly valueLabel: Label;

    constructor(settings?: Settings<StepperConfig>, context?: ComponentContext) {
        super('Stepper', DEFAULTS, settings, context);
        this.value = this.clamp(this.config.value);
        this.disabled = this.config.disabled;

        const icon = { width: SIZE, height: SIZE, variant: 'secondary' as const, iconSize: 16 };
        const button = (side: 'minus' | 'plus') => {
            const assets = this.config.pictures?.[side];
            return this.make(Button, assets ? { ...icon, assets } : { ...icon, icon: this.config.assets[side] });
        };
        this.minus = button('minus');
        this.plus = button('plus');
        this.field = this.make(Panel, { width: this.config.valueWidth, height: SIZE });
        this.valueLabel = this.make(Label, { size: 20, weight: '700', anchorX: 0.5, anchorY: 0.5 });
        this.addChild(this.field, this.valueLabel, this.minus, this.plus);

        this.bindHoldToRepeat(this.minus, -1);
        this.bindHoldToRepeat(this.plus, +1);
        this.onCommand('setValue', (v) => this.setValue(v, false));
        this.onCommand('setLimits', (limits) => this.setLimits(limits));
        this.onCommand('setDisabled', (v) => {
            this.disabled = v;
            this.render();
        });
        this.render();
    }

    get current(): number {
        return this.value;
    }

    get layoutWidth(): number {
        return SIZE * 2 + GAP * 2 + this.config.valueWidth;
    }

    get layoutHeight(): number {
        return SIZE;
    }

    override destroy(options?: Parameters<Component<StepperConfig>['destroy']>[0]): void {
        this.stopRepeat();
        super.destroy(options);
    }

    private bindHoldToRepeat(button: Button, direction: 1 | -1): void {
        this.listen(button.output.on('pressStart'), () => {
            this.nudge(direction);
            this.stopRepeat();
            const repeat = (delay: number) => {
                this.repeatTimer = setTimeout(() => this.nudge(direction) && repeat(REPEAT_MS), delay);
            };
            repeat(FIRST_REPEAT_MS);
        });
        this.listen(button.output.on('pressEnd'), () => this.stopRepeat());
    }

    private setLimits(limits: { min?: number; max?: number }): void {
        this.configure(limits);
        this.setValue(this.value, false);
    }

    /** One step; false if it hit a limit. */
    private nudge(direction: 1 | -1): boolean {
        if (this.disabled) return false;
        return this.setValue(this.value + direction * this.config.step, true);
    }

    private setValue(v: number, user: boolean): boolean {
        const next = this.clamp(v);
        if (next === this.value) return false;
        this.value = next;
        this.render();
        if (user) this.notify('change', next);
        return true;
    }

    private clamp(v: number): number {
        const { min, max, step } = this.config;
        const snapped = min + Math.round((v - min) / step) * step;
        return Math.min(max, Math.max(min, Number(snapped.toFixed(10))));
    }

    private stopRepeat(): void {
        if (this.repeatTimer) clearTimeout(this.repeatTimer);
        this.repeatTimer = null;
    }

    protected render(): void {
        const { min, max, valueWidth, format } = this.config;
        const theme = this.context.theme;
        this.field.x = SIZE + GAP;
        this.plus.x = SIZE + GAP * 2 + valueWidth;
        this.valueLabel.position.set(SIZE + GAP + valueWidth / 2, SIZE / 2);

        this.tell(this.minus, 'setDisabled', this.disabled || this.value <= min);
        this.tell(this.plus, 'setDisabled', this.disabled || this.value >= max);
        if (this.value <= min || this.value >= max) this.stopRepeat();

        this.tell(this.valueLabel, 'setText', format(this.value));
        this.tell(this.valueLabel, 'setColor', this.disabled ? theme.disabledText : null);
        this.tell(this.field, 'setSize', { width: valueWidth, height: SIZE });
    }
}
