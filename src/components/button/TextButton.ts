import { Text, type TextStyleFontWeight } from 'pixi.js';
import { Button, type ButtonOptions } from './Button';

export interface TextButtonOptions extends Omit<ButtonOptions, 'content' | 'width'> {
    text: string;
    /** Fixed width. If omitted the button sizes itself to the text. */
    width?: number;
    /** Default 48. */
    height?: number;
    /** Smallest auto width. Default 96. */
    minWidth?: number;
    /** Horizontal padding for auto width. Default 20. */
    paddingX?: number;
    /** Default 18. */
    fontSize?: number;
    fontWeight?: TextStyleFontWeight;
    fontFamily?: string;
}

/** {@link Button} with a text label. Same states; the text color follows the state. */
export class TextButton extends Button {
    private readonly labelText: Text;
    private readonly fixedWidth: number | undefined;
    private readonly minWidth: number;
    private readonly paddingX: number;

    constructor(options: TextButtonOptions) {
        const { text, fontSize = 18, fontWeight = '600', fontFamily = 'system-ui, -apple-system, Roboto, sans-serif' } = options;

        // Text is white; the button tints it per state
        const labelText = new Text({ text, style: { fontFamily, fontSize, fontWeight, fill: 0xffffff } });
        labelText.anchor.set(0.5);

        const minWidth = options.minWidth ?? 96;
        const paddingX = options.paddingX ?? 20;
        const width = options.width ?? Math.max(minWidth, Math.ceil(labelText.width + paddingX * 2));

        super({ ...options, width, height: options.height ?? 48, content: labelText });
        this.label = `TextButton:${text}`;

        this.labelText = labelText;
        this.fixedWidth = options.width;
        this.minWidth = minWidth;
        this.paddingX = paddingX;
    }

    get text(): string {
        return this.labelText.text;
    }

    /** Change the label. Auto-width buttons resize to fit. */
    set text(value: string) {
        if (value === this.labelText.text) return;
        this.labelText.text = value;
        // keep custom debug labels (e.g. "Key:a"); only update the default one
        if (this.label.startsWith('TextButton:')) this.label = `TextButton:${value}`;
        if (this.fixedWidth === undefined) {
            this.setSize(Math.max(this.minWidth, Math.ceil(this.labelText.width + this.paddingX * 2)));
        }
    }
}
