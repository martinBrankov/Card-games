import { Sprite } from 'pixi.js';
import { Label, Panel, type FontKind, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface TextPlateConfig {
    width: number;
    height: number;
    texts: { text: string };
    font: FontKind;
    /** Font size as a part of the height. */
    fontScale: number;
    /** null = theme text colour. */
    color: number | null;
    /** 'left' leaves room for the icon; 'center' centres the text. */
    align: 'left' | 'center';
    /** Several lines (separated by \n), centered and hanging from the top of the plate (a history, a score breakdown). */
    multiline: boolean;
    /** Space at the left / right (px); null = a part of the height. */
    padding: number | null;
    assets: {
        background: SkinAsset | null;
        /** A picture before the text (asset alias), e.g. a clock or a chess piece. */
        icon: string | null;
    };
}

export interface TextPlateCommands {
    setText: string;
    setColor: number | null;
    setWidth: number;
}

export type TextPlateOutput = object;

const PAD = 0.32;

const DEFAULTS: TextPlateConfig = {
    width: 180,
    height: 40,
    texts: { text: '' },
    font: 'serif',
    fontScale: 0.5,
    color: null,
    align: 'center',
    multiline: false,
    padding: null,
    assets: { background: null, icon: null },
};

/** A plate with one line of text (a name, a clock, „Твой ход“), with an optional picture before it. Origin = top-left. */
export class TextPlate extends Component<TextPlateConfig, TextPlateCommands, TextPlateOutput> {
    private readonly plate: Panel;
    private readonly icon = new Sprite();
    private readonly caption: Label;

    constructor(settings?: Settings<TextPlateConfig>, context?: ComponentContext) {
        super('TextPlate', DEFAULTS, settings, context);
        this.plate = this.make(Panel, { background: this.config.assets.background, width: this.config.width, height: this.config.height });
        this.caption = this.make(Label, { font: this.config.font, weight: '700', anchorX: 0.5, anchorY: this.config.multiline ? 0 : 0.5, align: this.config.multiline ? 'center' : 'left' });
        this.icon.anchor.set(0.5);
        this.addChild(this.plate, this.icon, this.caption);
        this.eventMode = 'none';
        this.onCommand('setText', (text) => this.configure({ texts: { text } }));
        this.onCommand('setColor', (color) => this.configure({ color }));
        this.onCommand('setWidth', (width) => this.configure({ width }));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    protected render(): void {
        const { width, height, texts, fontScale, color, align, assets, multiline, padding } = this.config;
        const pad = padding ?? height * PAD;
        this.tell(this.plate, 'setSize', { width, height });
        this.tell(this.plate, 'setBackground', assets.background);
        const texture = assets.icon ? this.context.assets.texture(assets.icon) : null;
        this.icon.visible = Boolean(texture);
        const iconSide = height * 0.62;
        if (texture) {
            this.icon.texture = texture;
            this.icon.setSize(iconSide * (texture.width / texture.height), iconSide);
            this.icon.position.set(pad + iconSide / 2, height / 2);
        }
        this.tell(this.caption, 'setText', texts.text);
        this.tell(this.caption, 'setSize', Math.round(height * fontScale));
        this.tell(this.caption, 'setColor', color);
        const left = texture ? pad + iconSide + height * 0.2 : pad;
        const textX = align === 'center' ? (left + width - pad) / 2 : left;
        this.caption.position.set(textX, multiline ? pad * 2 : height / 2);
        this.caption.scale.set(1);
        const room = width - left - pad;
        if (this.caption.width > room) this.caption.scale.set(room / this.caption.width);
        if (align === 'left') this.caption.x = left + this.caption.width / 2;
    }
}
