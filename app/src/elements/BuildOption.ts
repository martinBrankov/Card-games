import { Graphics, Rectangle, Sprite, Text } from 'pixi.js';
import { Control, type ControlCommands, type ControlConfig, type ControlOutput } from './base/Control';
import { type Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { fontFamily, type FontKind } from './base/theme';

export interface BuildOptionConfig extends ControlConfig {
    width: number;
    height: number;
    /** All texts come ready from the game: „Лунен обелиск“, „35“, „12 щета · 0,7 s“, „2,5 кл.“. */
    texts: { name: string; cost: string; effect: string; range: string };
    assets: {
        /** Picture of the thing to build (asset alias); null = a drawn sign. */
        picture: string | null;
    };
    /** The chosen one: thick accent outline, tinted fill and a ✓ in the corner. */
    selected: boolean;
    /** The player can not pay for it now: the price turns red with a „!“, the picture dims. */
    short: boolean;
    /** Scale the picture with nearest-neighbour (pixel art stays crisp). */
    pixelArt: boolean;
    font: FontKind;
}

export interface BuildOptionCommands extends ControlCommands {
    setSelected: boolean;
    setShort: boolean;
    setSize: { width: number; height: number };
}

export interface BuildOptionOutput extends ControlOutput {
    /** The option was tapped. */
    tap: void;
}

const DEFAULTS: BuildOptionConfig = {
    disabled: false,
    width: 124,
    height: 112,
    texts: { name: '', cost: '', effect: '', range: '' },
    assets: { picture: null },
    selected: false,
    short: false,
    pixelArt: false,
    font: 'serif',
};

/** Part of the height for the picture. */
const PICTURE = 0.4;
const PAD = 6;
/** Sign before the price and the reach. */
const COST_SIGN = '◆';
const RANGE_SIGN = '◎';

/**
 * One thing that can be built (a tower in a tower-defense game), shown as a tappable card: picture, name,
 * what it does, its price and its reach. The states differ by outline and sign as well as by colour:
 * *selected* – thick accent outline and a ✓ badge; *short* (can not pay) – the price in red with „!“;
 * *disabled* – dimmed. Origin = top-left.
 */
export class BuildOption extends Control<BuildOptionConfig, BuildOptionCommands, BuildOptionOutput> {
    private readonly art = new Graphics();
    private readonly picture = new Sprite();
    private readonly mark = new Graphics();
    private readonly nameText = new Text({ text: '' });
    private readonly effectText = new Text({ text: '' });
    private readonly costText = new Text({ text: '' });
    private readonly rangeText = new Text({ text: '' });
    private readonly badge = new Graphics();
    private readonly badgeText = new Text({ text: '✓' });

    constructor(settings?: Settings<BuildOptionConfig>, context?: ElementContext) {
        super('BuildOption', DEFAULTS, settings, context);
        this.picture.anchor.set(0.5, 1);
        this.nameText.anchor.set(0.5, 0);
        this.effectText.anchor.set(0.5, 0);
        this.costText.anchor.set(0, 1);
        this.rangeText.anchor.set(1, 1);
        this.badgeText.anchor.set(0.5);
        this.addChild(this.art, this.mark, this.picture, this.nameText, this.effectText, this.costText, this.rangeText, this.badge, this.badgeText);
        this.onCommand('setSelected', (selected) => {
            if (selected !== this.config.selected) this.configure({ selected });
        });
        this.onCommand('setShort', (short) => {
            if (short !== this.config.short) this.configure({ short });
        });
        this.onCommand('setSize', (size) => this.configure(size));
        this.ready();
    }

    get selected(): boolean {
        return this.config.selected;
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    protected override onTap(): void {
        this.notify('tap');
    }

    /** Set a text, then shrink it so it fits `maxWidth`. */
    private fit(text: Text, value: string, size: number, color: number, weight: '700' | '800' | '400', maxWidth: number): void {
        text.text = value;
        text.style = { fontFamily: fontFamily(this.context.theme, this.config.font), fontSize: size, fontWeight: weight, fill: color };
        text.scale.set(1);
        if (text.width > maxWidth) text.scale.set(maxWidth / text.width);
    }

    protected render(): void {
        const { width, height, texts, selected, short, assets, pixelArt } = this.config;
        const theme = this.context.theme;
        this.hitArea = new Rectangle(0, 0, width, height);
        const hover = this.state === 'hover' || this.state === 'pressed';
        const r = 12;
        const g = this.art.clear();
        g.roundRect(0, 0, width, height, r).fill({ color: selected ? theme.accent : this.state === 'pressed' ? theme.panelPressed : hover ? theme.panelHover : theme.panel, alpha: selected ? 0.3 : 0.94 });
        g.roundRect(0, 0, width, height, r).stroke({ width: selected ? 4 : 2, color: selected ? theme.accent : hover ? theme.borderHover : theme.border });

        // the picture (kept in proportion, standing on the line under it)
        const texture = assets.picture ? this.context.assets.texture(assets.picture) : null;
        const pictureH = height * PICTURE;
        const m = this.mark.clear();
        this.picture.visible = Boolean(texture);
        if (texture) {
            if (pixelArt) texture.source.scaleMode = 'nearest';
            this.picture.texture = texture;
            const k = Math.min(pictureH / texture.height, (width - PAD * 2) / texture.width);
            this.picture.setSize(texture.width * k, texture.height * k);
            this.picture.position.set(width / 2, PAD + pictureH);
            this.picture.alpha = short ? 0.55 : 1;
        } else {
            m.circle(width / 2, PAD + pictureH / 2, pictureH * 0.36).fill({ color: theme.info, alpha: short ? 0.5 : 1 }).stroke({ width: 2, color: theme.border });
        }

        const inner = width - PAD * 2;
        const nameY = PAD + pictureH + 4;
        this.fit(this.nameText, texts.name, 14, theme.text, '800', inner);
        this.nameText.position.set(width / 2, nameY);
        this.fit(this.effectText, texts.effect, 11, theme.muted, '700', inner);
        this.effectText.position.set(width / 2, nameY + 19);

        const bottom = height - PAD;
        this.fit(this.costText, `${COST_SIGN} ${texts.cost}${short ? ' !' : ''}`, 14, short ? theme.danger : theme.accent, '800', inner * 0.55);
        this.costText.position.set(PAD + 2, bottom);
        this.fit(this.rangeText, `${RANGE_SIGN} ${texts.range}`, 12, theme.text, '700', inner * 0.45);
        this.rangeText.position.set(width - PAD - 2, bottom);

        // ✓ badge on the chosen one
        this.badge.clear();
        this.badge.visible = this.badgeText.visible = selected;
        if (selected) {
            this.badge.circle(width - 14, 14, 11).fill(theme.accent).stroke({ width: 2, color: theme.onAccent });
            this.badgeText.style = { fontFamily: theme.font, fontSize: 14, fontWeight: '800', fill: theme.onAccent };
            this.badgeText.position.set(width - 14, 14);
        }
        this.alpha = this.disabled ? 0.45 : 1;
    }
}
