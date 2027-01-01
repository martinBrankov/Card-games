import { glassIcon } from '../elements/base/glassIcon';

import { glassFace } from '../elements/base/glass';
import { fadeHint, shadeHint } from './base/hint';
import { BetChips, type Wager } from './base/BetChips';
import { Graphics, Rectangle, Sprite } from 'pixi.js';
import { Label, Panel, type FontKind, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface TextPlateConfig {
    width: number;
    height: number;
    texts: { text: string };
    heading: string;
    /** A name along the left edge, its upright letters one under another; the text keeps the rest of the width. */
    sideHeading: string;
    divider: boolean;
    font: FontKind;
    /** Font size as a part of the height. */
    fontScale: number;
    /** null = theme text colour. */
    color: number | null;
    /** 'left' leaves room for the icon; 'center' centres the text. */
    align: 'left' | 'center';
    /** Several lines (separated by \n), centered and hanging from the top of the plate (a history, a score breakdown). */
    multiline: boolean;
    /** With `multiline`: the plate is as tall as its lines (`height` only gives the font size), which are centred in it. */
    fitHeight: boolean;
    /** With `multiline`: long lines wrap at the plate's width, the font gets smaller until the text fits the height, and the text is centred (a speech bubble). */
    wrap: boolean;
    /** Space at the left / right (px); multiline plates also start the text twice this far from the top. null = a part of the height (one line) or of the font size (multiline). */
    padding: number | null;
    /** Takes taps on the whole plate (`tap` output), e.g. a speech bubble that goes on to the next sentence. */
    tappable: boolean;
    assets: {
        background: SkinAsset | null;
        /** A picture before the text (asset alias), e.g. a clock or a chess piece. */
        icon: string | null;
    };
}

export type NoticeTone = 'normal' | 'error';

export interface TextPlateCommands {
    setText: string;
    /** Says this instead of its text until null: a word of the page to the player; an error stands on red. */
    setNotice: { text: string; tone: NoticeTone } | null;
    setBank: number;
    wager: Wager;
    setColor: number | null;
    setWidth: number;
    /** A new height (a plate that fills the room a screen leaves it). */
    setHeight: number;
}

export interface TextPlateOutput {
    /** The plate was tapped (only with `tappable`). */
    tap: void;
    /** A line used only for temporary help (`asHint()`): true when a hint starts, false once it has faded out
     * (or the text went empty) – the screen can give the line's room away meanwhile. */
    hint: boolean;
}

/** A plate at least this wide can say a sentence. */
const SENTENCE = 240;
const PAD = 0.32;
/** Over and under the lines of a plate with `fitHeight`, together. */
const FIT_PAD = 6;
/** An error (`setNotice`): the field, its edge and the letters. */
const ERROR = { fill: 0x9c1a22, edge: 0xffb4a6, ink: 0xffffff };
/** The smallest font a wrapping plate shrinks to. */
const MIN_WRAP_FONT = 9;
/** Default padding of a multiline plate, as a part of the font size (its text then starts one font size below the top). */
const MULTILINE_PAD = 0.5;

const DEFAULTS: TextPlateConfig = {
    width: 180,
    height: 40,
    texts: { text: '' },
    heading: '',
    sideHeading: '',
    divider: false,
    font: 'serif',
    fontScale: 0.5,
    color: null,
    align: 'center',
    multiline: false,
    wrap: false,
    fitHeight: false,
    padding: null,
    tappable: false,
    assets: { background: null, icon: null },
};

/** A plate with one line of text (a name, a clock, „Твой ход“), with an optional picture before it. Origin = top-left. */
export class TextPlate extends Component<TextPlateConfig, TextPlateCommands, TextPlateOutput> {
    private readonly plate: Panel;
    private bank?: BetChips;
    private readonly icon = new Sprite();
    private readonly heading?: Label;
    private readonly sideHeading?: Label;
    private readonly divider?: Graphics;
    private readonly caption: Label;
    private shade?: Graphics;
    private temporary?: boolean | string;
    private lastHint?: string;
    private helping = false;
    private notice: TextPlateCommands['setNotice'] = null;
    /** The height drawn now (`fitHeight`). */
    private shownHeight = 0;

    /** Pass a string if only that instruction is temporary and the same line also displays live data. */
    asHint(temporary: boolean | string = true): this {
        if (this.temporary === temporary) return this;
        this.temporary = temporary;
        this.lastHint = undefined;
        this.shade ??= this.addChildAt(new Graphics(), 0);
        if (this.uiLook.glass) {
            this.render();
        } else this.renderHint(this.config.texts.text);
        return this;
    }

    /** The line shows nothing but temporary help (`asHint()` with no live data). */
    get helpOnly(): boolean {
        return this.temporary === true;
    }

    /** A line of live messages (`asHint(false)`), wide enough for a sentence: it can take a notice. */
    get speaks(): boolean {
        return this.temporary !== undefined && this.temporary !== true && this.config.width >= SENTENCE;
    }

    /** A help-only line is showing a hint now (not faded out, not empty). */
    get hinting(): boolean {
        return this.helping;
    }

    private setHelping(on: boolean): void {
        if (this.helping === on) return;
        this.helping = on;
        this.notify('hint', on);
    }

    private renderHint(text: string) {
        if (!this.shade) return;
        this.plate.visible = false;
        if (this.config.tappable) this.hitArea = new Rectangle(0, 0, this.config.width, this.config.height);
        this.shade.visible = !!text;
        const caption = this.caption;
        const withIcon = this.icon.visible && this.config.align === 'center' && !this.config.multiline && !this.bank;
        const prefix = withIcon ? this.icon.width + this.shownHeight * 0.2 : 0;
        if (withIcon) this.icon.x = caption.x - caption.width / 2 - prefix + this.icon.width / 2;
        if (this.notice?.tone === 'error') {
            const w = Math.min(this.config.width, caption.width + prefix + 24);
            const x = Math.max(0, Math.min(this.config.width - w, caption.x - (prefix + w) / 2));
            this.shade.clear().roundRect(x, 0, w, this.shownHeight, Math.min(14, this.shownHeight / 2)).fill({ color: ERROR.fill, alpha: 0.96 }).stroke({ color: ERROR.edge, width: 1.2 });
        } else if (this.uiLook.glass) {
            const w = Math.min(this.config.width, caption.width + prefix + 26);
            const x = Math.max(0, Math.min(this.config.width - w, caption.x - (prefix + w) / 2));
            glassFace(this.shade.clear(), this.frost, x, 0, w, this.shownHeight);
        } else if (this.uiLook.table) {
            const w = Math.min(this.config.width, caption.width + prefix + 24);
            const x = Math.max(0, Math.min(this.config.width - w, caption.x - (prefix + w) / 2));
            this.shade.clear().roundRect(x, 0, w, this.shownHeight, 14)
                .fill({ color: this.uiLook.table.palette.panel, alpha: .86 }).stroke({ color: 0xefbb5f, alpha: this.uiLook.table.adventure ? .85 : .3, width: 1.2 });
        } else shadeHint(this.shade, caption.x - prefix / 2, this.shownHeight / 2, caption.width + prefix, caption.height);
        if (this.lastHint === text) return;
        this.lastHint = text;
        this.alpha = 1;
        this.onRender = null;
        const helpOnly = this.temporary === true;
        if (!text || (!helpOnly && this.temporary !== text)) {
            this.setHelping(false);
            return;
        }
        if (helpOnly) this.setHelping(true);
        fadeHint(this, undefined, helpOnly ? () => this.setHelping(false) : undefined);
    }

    constructor(settings?: Settings<TextPlateConfig>, context?: ComponentContext) {
        super('TextPlate', DEFAULTS, settings, context);
        this.plate = this.make(Panel, { control: this.config.tappable, background: this.config.assets.background, width: this.config.width, height: this.config.height });
        this.caption = this.make(Label, { font: this.config.font, weight: '700', anchorX: 0.5 });
        this.icon.anchor.set(0.5);
        this.addChild(this.plate, this.icon, this.caption);
        if (this.config.heading) {
            this.heading = this.make(Label, { texts: { text: this.config.heading }, size: 13, weight: '400', color: this.uiLook.glass && this.config.tappable ? this.frost.ink : 0xd8dce2, anchorX: 0.5, anchorY: 0.5 });
            this.addChild(this.heading);
        }
        if (this.config.sideHeading) {
            this.sideHeading = this.make(Label, { texts: { text: [...this.config.sideHeading].join('\n') }, font: this.config.font, weight: '700', align: 'center', anchorX: 0.5, anchorY: 0.5 });
            this.addChild(this.sideHeading);
        }
        if (this.config.divider) this.addChild(this.divider = new Graphics());
        this.on('pointertap', () => this.notify('tap'));
        this.onCommand('setBank', (amount) => {
            if (!this.bank) {
                this.bank = new BetChips(this.context);
                this.addChild(this.bank);
                this.render();
            }
            if (!this.config.assets.icon) this.bank.show(amount);
        });
        this.onCommand('wager', (bet) => this.bank?.send(bet));
        this.onCommand('setText', (text) => this.configure({ texts: { text } }));
        this.onCommand('setNotice', (notice) => {
            if (notice?.text === this.notice?.text && notice?.tone === this.notice?.tone) return;
            this.notice = notice;
            this.render();
        });
        this.onCommand('setColor', (color) => this.configure({ color }));
        this.onCommand('setWidth', (width) => this.configure({ width }));
        this.onCommand('setHeight', (height) => {
            if (height !== this.config.height) this.configure({ height });
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.shownHeight;
    }

    protected render(): void {
        const { width, height, fontScale, align, assets, multiline, wrap, fitHeight, padding, tappable } = this.config;
        const text = this.notice?.text ?? this.config.texts.text;
        const color = this.notice?.tone === 'error' ? ERROR.ink : this.config.color;
        this.eventMode = tappable ? 'static' : 'none';
        if (this.uiLook.glass) {
            this.caption.alpha = tappable ? this.frost.preset.textAlpha / 100 : 1;
            if (this.heading) this.heading.alpha = this.caption.alpha;
        }
        this.cursor = tappable ? 'pointer' : 'default';
        const fontSize = Math.round(height * fontScale);
        const pad = padding ?? (multiline ? fontSize * MULTILINE_PAD : height * PAD);
        this.tell(this.plate, 'setSize', { width, height });
        this.tell(this.plate, 'setBackground', assets.background);
        const texture = assets.icon ? this.context.assets.texture(assets.icon) : null;
        this.icon.visible = Boolean(texture);
        const iconSide = height * 0.62;
        if (texture) {
            this.icon.texture = texture;
            if (this.uiLook.glass) glassIcon(this.icon, tappable ? this.frost.preset : undefined);
            this.icon.setSize(iconSide * (texture.width / texture.height), iconSide);
            this.icon.position.set(pad + iconSide / 2, height / 2);
        }
        this.bank?.position.set(texture ? this.icon.x : pad + 9, height / 2 + 7);
        const side = this.sideHeading ? Math.round(fontSize * 1.3) : 0;
        const left = side + (texture ? pad + iconSide + height * 0.2 : this.bank ? pad + 23 : pad);
        // anchor and alignment follow `multiline` here (not only in the constructor), so it can be switched later
        const wrapWidth = multiline && wrap ? Math.max(1, width - left - pad) : 0;
        this.caption.configure({ texts: { text }, size: fontSize, color: this.uiLook.glass && this.notice?.tone !== 'error' && (tappable || this.shade) ? this.frost.ink : color, anchorY: multiline ? 0 : 0.5, align: multiline ? 'center' : 'left', wrapWidth });
        const textX = align === 'center' ? (left + width - pad) / 2 : left;
        this.caption.position.set(textX, multiline ? pad * 2 : this.heading ? height * 0.68 : height / 2);
        if (this.sideHeading) {
            this.sideHeading.configure({ size: fontSize, color: this.uiLook.glass && tappable ? this.frost.ink : color });
            this.sideHeading.position.set(pad / 2 + side / 2, height / 2);
        }
        this.heading?.position.set(textX, height * 0.28);
        this.divider?.clear().moveTo(width, 10).lineTo(width, height - 10).stroke({ width: 1, color: 0xffffff, alpha: 0.4 });
        this.caption.scale.set(1);
        if (wrapWidth) {
            // a speech bubble: smaller font until the wrapped text fits, then centred in the height
            let size = fontSize;
            while (this.caption.height > height - pad && size > MIN_WRAP_FONT) this.caption.configure({ size: --size });
            this.caption.y = Math.max(pad / 2, (height - this.caption.height) / 2);
        }
        const room = width - left - pad;
        if (this.caption.width > room) this.caption.scale.set(room / this.caption.width);
        if (align === 'left') this.caption.x = left + this.caption.width / 2;
        this.shownHeight = height;
        if (multiline && fitHeight) {
            this.shownHeight = Math.max(height, Math.ceil(this.caption.height) + FIT_PAD);
            this.caption.y = (this.shownHeight - this.caption.height) / 2;
            this.tell(this.plate, 'setSize', { width, height: this.shownHeight });
        }
        this.renderHint(text);
    }
}
