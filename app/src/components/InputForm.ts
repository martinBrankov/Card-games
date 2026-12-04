import { Container } from 'pixi.js';
import { TextInput, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** The characters a field accepts: 'code' = capital Latin letters and digits (room codes). */
export type FieldCharset = 'all' | 'letters' | 'digits' | 'code';

export interface FormField {
    id: string;
    placeholder: string;
    maxLength: number;
    charset: FieldCharset;
    value?: string;
}

export interface InputFormConfig {
    width: number;
    /** Height of one field. */
    fieldHeight: number;
    gap: number;
    fontSize: number;
    fields: FormField[];
}

export interface InputFormCommands {
    /** Replace all the fields (their values too). */
    setFields: FormField[];
    setValue: { id: string; value: string };
    blur: void;
    setEnabled: boolean;
}

export interface InputFormOutput {
    change: { id: string; value: string };
    /** Enter in a field. */
    submit: { id: string };
}

const CODE = /[A-Z0-9]/;
const DEFAULTS: InputFormConfig = { width: 330, fieldHeight: 44, gap: 8, fontSize: 17, fields: [] };

/** A stack of text fields (name, room code, hints): the game reads the values through `change` and never touches the inputs. Origin = top-left. */
export class InputForm extends Component<InputFormConfig, InputFormCommands, InputFormOutput> {
    private readonly column = new Container({ label: 'fields' });
    private inputs = new Map<string, TextInput>();

    constructor(settings?: Settings<InputFormConfig>, context?: ComponentContext) {
        super('InputForm', DEFAULTS, settings, context);
        this.addChild(this.column);
        this.onCommand('setFields', (fields) => this.configure({ fields }));
        this.onCommand('setValue', ({ id, value }) => {
            const input = this.inputs.get(id);
            if (input) this.tell(input, 'setValue', value);
        });
        this.onCommand('blur', () => this.inputs.forEach((input) => this.tell(input, 'blur')));
        this.onCommand('setEnabled', (enabled) => this.inputs.forEach((input) => this.tell(input, 'setDisabled', !enabled)));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        const { fields, fieldHeight, gap } = this.config;
        return Math.max(0, fields.length * (fieldHeight + gap) - gap);
    }

    /** Current text of a field ('' if unknown). */
    valueOf(id: string): string {
        return this.inputs.get(id)?.text ?? '';
    }

    protected render(): void {
        for (const child of this.column.removeChildren()) child.destroy({ children: true });
        this.inputs = new Map();
        const { fields, width, fieldHeight, gap, fontSize } = this.config;
        fields.forEach((field, i) => {
            const input = this.make(TextInput, {
                id: `${this.id}-${field.id}`,
                width,
                height: fieldHeight,
                fontSize,
                maxLength: field.maxLength,
                charset: field.charset === 'code' ? CODE : field.charset,
                value: field.value ?? '',
                texts: { placeholder: field.placeholder },
            });
            input.y = i * (fieldHeight + gap);
            this.listen(input.output.on('change'), (value) => this.notify('change', { id: field.id, value }));
            this.listen(input.output.on('submit'), () => this.notify('submit', { id: field.id }));
            this.inputs.set(field.id, input);
            this.column.addChild(input);
        });
    }
}
