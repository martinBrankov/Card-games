import { Label, TextInput, type DeepPartial, type Settings, type StateLook, type TextInputLook } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface TextField {
    /** Small title above the field (e.g. „1 · Подсказка“). */
    label: string;
    placeholder: string;
    /** 0 = unlimited. */
    maxLength: number;
}

export interface TextFieldsConfig {
    fields: TextField[];
    width: number;
    fieldHeight: number;
    fontSize: number;
    /** Space between two fields. */
    gap: number;
    /** Looks of the fields (e.g. a picture per state); null = the theme's drawn box. */
    assets: { field: DeepPartial<Record<TextInputLook, StateLook>> | null };
}

export interface TextFieldsCommands {
    /** Values of the fields in order (missing ones stay). */
    setValues: string[];
    setEnabled: boolean;
    /** Put the cursor into a field. */
    focus: number;
}

export interface TextFieldsOutput {
    change: { index: number; text: string };
    /** Enter in a field. */
    submit: number;
}

const DEFAULTS: TextFieldsConfig = { fields: [], width: 320, fieldHeight: 44, fontSize: 17, gap: 8, assets: { field: null } };
const LABEL_H = 20;

/**
 * A few labelled text fields one under the other (a player's name, the leader's two clues).
 * The on-screen keyboard opens by itself for them; the game reads what was typed from `change`.
 */
export class TextFields extends Component<TextFieldsConfig, TextFieldsCommands, TextFieldsOutput> {
    private inputs: TextInput[] = [];
    private labels: Label[] = [];
    private values: string[] = [];
    private enabled = true;

    constructor(settings?: Settings<TextFieldsConfig>, context?: ComponentContext) {
        super('TextFields', DEFAULTS, settings, context);
        this.onCommand('setValues', (values) => {
            values.forEach((v, i) => {
                this.values[i] = v;
                if (this.inputs[i] && this.inputs[i].text !== v) this.tell(this.inputs[i], 'setValue', v);
            });
        });
        this.onCommand('setEnabled', (enabled) => {
            this.enabled = enabled;
            for (const input of this.inputs) this.tell(input, 'setDisabled', !enabled);
            if (!enabled) for (const input of this.inputs) this.tell(input, 'blur');
        });
        this.onCommand('focus', (i) => this.inputs[i] && this.tell(this.inputs[i], 'focus'));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        const { fields, fieldHeight, gap } = this.config;
        return fields.length * (LABEL_H + fieldHeight) + Math.max(0, fields.length - 1) * gap;
    }

    protected render(): void {
        for (const c of this.removeChildren()) c.destroy({ children: true });
        const { fields, width, fieldHeight, fontSize, gap } = this.config;
        this.inputs = [];
        this.labels = [];
        fields.forEach((field, i) => {
            const y = i * (LABEL_H + fieldHeight + gap);
            const label = this.make(Label, { texts: { text: field.label }, size: 13, weight: '700', color: this.context.theme.muted });
            label.position.set(4, y);
            const input = this.make(TextInput, {
                id: `${this.id}-field${i}`,
                width,
                height: fieldHeight,
                fontSize,
                maxLength: field.maxLength,
                value: this.values[i] ?? '',
                disabled: !this.enabled,
                texts: { placeholder: field.placeholder },
                assets: this.config.assets.field ?? {},
            });
            input.position.set(0, y + LABEL_H);
            this.listen(input.output.on('change'), (text) => {
                this.values[i] = text;
                this.notify('change', { index: i, text });
            });
            this.listen(input.output.on('submit'), () => {
                this.notify('submit', i);
                if (this.inputs[i + 1]) this.tell(this.inputs[i + 1], 'focus');
                else this.tell(input, 'blur');
            });
            this.addChild(label, input);
            this.labels.push(label);
            this.inputs.push(input);
        });
    }
}
