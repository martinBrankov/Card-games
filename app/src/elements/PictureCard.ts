import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { Element, type Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { ease, tween } from './base/tween';

/** A card known only by a unique id and the name of its picture (not by rank / suit). */
export interface PictureCardData {
    /** Unique in its deck (two copies of one picture have two ids). */
    id: string;
    /** Key of the picture in `assets.faces`. */
    face: string;
    /** Only its back is seen: the picture is made up. */
    hidden?: boolean;
}

export interface PictureCardAssets {
    /** Pictures by face key: asset alias / URL or Texture. */
    faces: Record<string, string | Texture>;
    /** Picture of the back; null = drawn. */
    back: string | Texture | null;
}

export interface PictureCardConfig {
    card: PictureCardData;
    faceUp: boolean;
    width: number;
    /** Height / width (the pictures of „Руни“ are 240 × 336 = 1.4). */
    ratio: number;
    /** Colour of the outline (e.g. „this card may be played“); null = none. */
    outline: number | null;
    interactive: boolean;
    assets: Partial<PictureCardAssets>;
}

export interface PictureCardCommands {
    setCard: PictureCardData;
    setFaceUp: boolean;
    /** Animated turn-over (ms). */
    flip: number | null;
    setOutline: number | null;
}

export interface PictureCardOutput {
    tap: PictureCardData;
}

const DEFAULTS: PictureCardConfig = { card: { id: '', face: '' }, faceUp: true, width: 80, ratio: 1.4, outline: null, interactive: true, assets: {} };
const OUTLINE_WIDTH = 3;
const CORNER = 0.09;

/**
 * A card drawn from pictures chosen by key: `faces[card.face]` on the front, `back` behind.
 * For games whose cards are not rank / suit (e.g. „Руни“); `PlayingCard` stays the classic card.
 * Origin = center. Without a picture it draws a plain card with the key written on it.
 */
export class PictureCard extends Element<PictureCardConfig, PictureCardCommands, PictureCardOutput> {
    /** Moves for flips, so the outer position stays under the parent's control. */
    private readonly body = new Container();
    private readonly ring = new Graphics();
    private faceUp: boolean;
    private flipping = false;

    constructor(settings?: Settings<PictureCardConfig>, context?: ElementContext) {
        super('PictureCard', DEFAULTS, settings, context);
        this.faceUp = this.config.faceUp;
        this.addChild(this.body, this.ring);
        this.on('pointertap', () => this.notify('tap', this.card));
        this.onCommand('setCard', (card) => this.configure({ card }));
        this.onCommand('setFaceUp', (v) => this.configure({ faceUp: v }));
        this.onCommand('flip', (ms) => void this.flip(ms ?? undefined));
        this.onCommand('setOutline', (color) => this.configure({ outline: color }));
        this.render();
    }

    get card(): PictureCardData {
        return { ...this.config.card };
    }

    get cardWidth(): number {
        return this.config.width;
    }

    get cardHeight(): number {
        return Math.round(this.config.width * this.config.ratio);
    }

    get layoutWidth(): number {
        return this.cardWidth;
    }

    get layoutHeight(): number {
        return this.cardHeight;
    }

    get isFaceUp(): boolean {
        return this.faceUp;
    }

    /** Turn over with a squeeze; resolves when done (used by `moveTo(..., { flip: true })`). */
    async flip(duration = 260): Promise<void> {
        if (this.flipping) return;
        this.flipping = true;
        await tween(this.body.scale, { x: 0 }, duration / 2, ease.inQuad).done;
        if (this.destroyed) return;
        this.faceUp = !this.faceUp;
        this.config = { ...this.config, faceUp: this.faceUp };
        this.drawBody();
        await tween(this.body.scale, { x: 1 }, duration / 2, ease.outQuad).done;
        this.flipping = false;
    }

    protected override onConfigure(): void {
        this.faceUp = this.config.faceUp;
    }

    protected render(): void {
        this.eventMode = this.config.interactive ? 'static' : 'none';
        this.cursor = 'pointer';
        this.drawBody();
        this.drawOutline();
    }

    private drawBody(): void {
        for (const child of this.body.removeChildren()) child.destroy();
        const ref = this.faceUp ? this.config.assets.faces?.[this.config.card.face] : this.uiLook.table?.deck.get('back') ?? this.config.assets.back;
        const texture = ref instanceof Texture ? ref : ref ? this.context.assets.texture(ref) : null;
        if (texture) {
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5);
            sprite.width = this.cardWidth;
            sprite.height = this.cardHeight;
            this.body.addChild(sprite);
        } else this.body.addChild(...this.drawnCard());
    }

    /** A plain card (no picture loaded): panel, and the face key on the front. */
    private drawnCard(): Container[] {
        const { cardWidth: w, cardHeight: h } = this;
        const theme = this.context.theme;
        const g = new Graphics()
            .roundRect(-w / 2, -h / 2, w, h, w * CORNER)
            .fill(this.faceUp ? theme.panel : theme.accent)
            .stroke({ width: 1.5, color: theme.border });
        if (!this.faceUp) return [g];
        const label = new Text({ text: this.config.card.face, style: { fill: theme.text, fontSize: Math.max(9, w * 0.14), wordWrap: true, wordWrapWidth: w - 8, align: 'center' } });
        label.anchor.set(0.5);
        return [g, label];
    }

    private drawOutline(): void {
        const { cardWidth: w, cardHeight: h } = this;
        const pad = OUTLINE_WIDTH / 2 + 1;
        this.ring.clear();
        if (this.config.outline === null) return;
        this.ring.roundRect(-w / 2 - pad, -h / 2 - pad, w + pad * 2, h + pad * 2, w * CORNER + pad).stroke({ width: OUTLINE_WIDTH, color: this.config.outline });
    }
}
