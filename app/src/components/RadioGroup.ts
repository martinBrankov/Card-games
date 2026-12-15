import { RadioButton, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface RadioOption {
    value: string;
    label: string;
    disabled?: boolean;
}

export interface RadioGroupConfig {
    options: RadioOption[];
    value: string | null;
    direction: 'vertical' | 'horizontal';
    /** Space between options; null = 4 vertical / 24 horizontal. */
    gap: number | null;
    disabled: boolean;
    plates?: { off: string | null; on: string | null };
}

export interface RadioGroupCommands {
    setValue: string;
    setDisabled: boolean;
}

export interface RadioGroupOutput {
    change: string;
}

const DEFAULTS: RadioGroupConfig = { options: [], value: null, direction: 'vertical', gap: null, disabled: false };

/** Radio buttons where exactly one is selected. */
export class RadioGroup extends Component<RadioGroupConfig, RadioGroupCommands, RadioGroupOutput> {
    private value: string | null;
    private readonly radios: RadioButton[] = [];

    constructor(settings?: Settings<RadioGroupConfig>, context?: ComponentContext) {
        super('RadioGroup', DEFAULTS, settings, context);
        this.value = this.config.value;
        this.createOptions();
        this.onCommand('setValue', (v) => this.select(v, false));
        this.onCommand('setDisabled', (v) => this.setDisabled(v));
        this.render();
    }

    get selected(): string | null {
        return this.value;
    }

    get layoutWidth(): number {
        const last = this.radios[this.radios.length - 1];
        return this.config.direction === 'horizontal' && last ? last.x + last.rowWidth : Math.max(0, ...this.radios.map((r) => r.rowWidth));
    }

    get layoutHeight(): number {
        const last = this.radios[this.radios.length - 1];
        return last ? last.y + last.rowHeight : 0;
    }

    private createOptions(): void {
        for (const option of this.config.options) {
            const radio = this.make(RadioButton, {
                plates: this.config.plates,
                texts: { label: option.label },
                value: option.value,
                selected: option.value === this.value,
                disabled: this.config.disabled || !!option.disabled,
            });
            this.listen(radio.output.on('select'), (v) => this.select(v, true));
            this.radios.push(radio);
            this.addChild(radio);
        }
    }

    private select(value: string, user: boolean): void {
        if (value === this.value) return;
        this.value = value;
        for (const radio of this.radios) this.tell(radio, 'setSelected', radio.value === value);
        if (user) this.notify('change', value);
    }

    private setDisabled(disabled: boolean): void {
        this.radios.forEach((radio, i) => this.tell(radio, 'setDisabled', disabled || !!this.config.options[i].disabled));
    }

    protected render(): void {
        const vertical = this.config.direction === 'vertical';
        const gap = this.config.gap ?? (vertical ? 4 : 24);
        let x = 0;
        let y = 0;
        for (const radio of this.radios) {
            radio.position.set(x, y);
            if (vertical) y += radio.rowHeight + gap;
            else x += radio.rowWidth + gap;
        }
    }
}
