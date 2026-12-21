import { cardTheme } from './base/cardTheme';
import { glass } from '../../../shared/gameSkin';
import { glassText, ink } from './base/glass';
import { Text, type TextStyleAlign, type TextStyleFontWeight } from 'pixi.js';
import { Element, type Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { fontFamily, type FontKind } from './base/theme';

export interface LabelConfig {
    texts: { text: string };
    /** Font size in px. */
    size: number;
    weight: TextStyleFontWeight;
    /** Color; null = theme text color. */
    color: number | null;
    /** 'mono' for numbers / code, 'serif' for a classic look. */
    font: FontKind;
    /** Wrap at this width (0 = no wrap). */
    wrapWidth: number;
    align: TextStyleAlign;
    /** Anchor: 0 = left/top, 0.5 = center, 1 = right/bottom. */
    anchorX: number;
    anchorY: number;
    /** Cut with "…" if wider than this (0 = never). */
    maxWidth: number;
}

export interface LabelCommands {
    setText: string;
    setColor: number | null;
    /** Font size in points. */
    setSize: number;
}

export type LabelOutput = object;

const DEFAULTS: LabelConfig = {
    texts: { text: '' },
    size: 16,
    weight: '400',
    color: null,
    font: 'ui',
    wrapWidth: 0,
    align: 'left',
    anchorX: 0,
    anchorY: 0,
    maxWidth: 0,
};

/** Text element. */
export class Label extends Element<LabelConfig, LabelCommands, LabelOutput> {
    private readonly text: Text;

    constructor(settings?: Settings<LabelConfig>, context?: ElementContext) {
        super('Label', DEFAULTS, settings, context);
        this.text = new Text({ text: '' });
        this.addChild(this.text);

        this.onCommand('setText', (t) => this.configure({ texts: { text: t } }));
        this.onCommand('setSize', (size) => this.configure({ size }));
        this.onCommand('setColor', (c) => this.configure({ color: c }));
        this.render();
    }

    get value(): string {
        return this.config.texts.text;
    }

    get layoutWidth(): number {
        return this.text.width;
    }

    get layoutHeight(): number {
        return this.text.height;
    }

    protected render(): void {
        const c = this.config;
        const theme = this.context.theme;
        this.text.style = {
            fontFamily: fontFamily(theme, c.font),
            fontSize: c.size,
            fontWeight: c.weight,
            fill: c.color ?? theme.text,
            ...(glass && c.color === ink ? glassText() : {}),
            align: c.align,
            wordWrap: c.wrapWidth > 0,
            wordWrapWidth: c.wrapWidth || 100,
            breakWords: c.wrapWidth > 0,
            // Lora's bold capitals reach past their advance (the last „X“ of a line was cut): room around the glyphs.
            ...(cardTheme && c.font === 'serif' ? { padding: Math.ceil(c.size * 0.25) } : {}),
        };
        this.text.text = c.texts.text;
        this.truncate();
        this.text.anchor.set(c.anchorX, c.anchorY);
    }

    private truncate(): void {
        const max = this.config.maxWidth;
        if (max <= 0) return;
        while (this.text.width > max && this.text.text.length > 1) {
            this.text.text = this.text.text.slice(0, -2) + '…';
        }
    }
}
