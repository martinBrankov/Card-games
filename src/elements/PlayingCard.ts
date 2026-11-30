import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { Element, type Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { ease, tween } from './base/tween';

export type Suit = 'S' | 'H' | 'D' | 'C';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export interface CardData {
    rank: Rank;
    suit: Suit;
}

export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
export const RANKS: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** "AS", "10H"… */
export function cardCode(card: CardData): string {
    return `${card.rank}${card.suit}`;
}

const SUIT_SYMBOL: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };

export interface PlayingCardAssets {
    /** Back image (asset alias / URL / Texture). null = drawn pattern. */
    back: string | Texture | null;
    /** Face images by code ("AS", "10H"…). Missing cards are drawn. */
    faces: Record<string, string | Texture>;
    red: number;
    black: number;
    paper: number;
    backColor: number;
}

export interface PlayingCardConfig {
    card: CardData;
    faceUp: boolean;
    /** Width in px; height keeps the 5:7 ratio. */
    width: number;
    /** Tappable. */
    interactive: boolean;
    assets: Partial<PlayingCardAssets>;
}

export interface PlayingCardCommands {
    setCard: CardData;
    setFaceUp: boolean;
    /** Animated turn-over (ms). */
    flip: number | void;
    setSelected: boolean;
}

export interface PlayingCardOutput {
    tap: CardData;
    flipped: boolean;
}

const DEFAULTS: PlayingCardConfig = { card: { rank: 'A', suit: 'S' }, faceUp: true, width: 100, interactive: true, assets: {} };

const DRAWN: PlayingCardAssets = { back: null, faces: {}, red: 0xc62828, black: 0x1b1f24, paper: 0xfdfdf8, backColor: 0x23447a };

/**
 * A playing card. Origin = center, so it rotates / flips around the middle.
 * Drawn by default; give `assets.back` / `assets.faces` to use your own pictures.
 */
export class PlayingCard extends Element<PlayingCardConfig, PlayingCardCommands, PlayingCardOutput> {
    static readonly RATIO = 1.4;

    /** Moves for lift / flip, so the outer position stays under the parent's control. */
    private readonly body = new Container();
    private readonly face = new Container();
    private readonly back = new Container();
    private faceUp: boolean;
    private selected = false;
    private flipping = false;
    private drawnFaceFor = '';

    constructor(settings?: Settings<PlayingCardConfig>, context?: ElementContext) {
        super('PlayingCard', DEFAULTS, settings, context);
        this.faceUp = this.config.faceUp;
        this.body.addChild(this.face, this.back);
        this.addChild(this.body);
        this.on('pointertap', () => this.notify('tap', this.card));

        this.onCommand('setCard', (card) => this.configure({ card }));
        this.onCommand('setFaceUp', (v) => this.setFaceUp(v));
        this.onCommand('flip', (ms) => void this.flip(ms ?? undefined));
        this.onCommand('setSelected', (v) => this.setSelected(v));
        this.drawBack();
        this.render();
    }

    get card(): CardData {
        return { ...this.config.card };
    }

    get code(): string {
        return cardCode(this.config.card);
    }

    get isFaceUp(): boolean {
        return this.faceUp;
    }

    get isSelected(): boolean {
        return this.selected;
    }

    get cardWidth(): number {
        return this.config.width;
    }

    get cardHeight(): number {
        return Math.round(this.config.width * PlayingCard.RATIO);
    }

    get layoutWidth(): number {
        return this.cardWidth;
    }

    get layoutHeight(): number {
        return this.cardHeight;
    }

    /** Animated turn-over; resolves when done (also used by card animations). */
    async flip(duration = 260): Promise<void> {
        if (this.flipping) return;
        this.flipping = true;
        await tween(this.body.scale, { x: 0 }, duration / 2, ease.inQuad).done;
        if (this.destroyed) return;
        this.setFaceUp(!this.faceUp);
        await tween(this.body.scale, { x: 1 }, duration / 2, ease.outQuad).done;
        this.flipping = false;
        if (!this.destroyed) this.notify('flipped', this.faceUp);
    }

    protected override onConfigure(): void {
        this.faceUp = this.config.faceUp;
        this.drawBack();
    }

    private setFaceUp(v: boolean): void {
        this.faceUp = v;
        this.render();
    }

    private setSelected(v: boolean): void {
        if (v === this.selected) return;
        this.selected = v;
        tween(this.body, { y: v ? -this.cardHeight * 0.15 : 0 }, 140, ease.outQuad);
    }

    protected render(): void {
        this.eventMode = this.config.interactive ? 'static' : 'none';
        this.cursor = 'pointer';
        if (this.faceUp && this.drawnFaceFor !== this.faceKey()) this.drawFace();
        this.face.visible = this.faceUp;
        this.back.visible = !this.faceUp;
    }

    private assets(): PlayingCardAssets {
        return { ...DRAWN, ...this.config.assets };
    }

    private faceKey(): string {
        return `${this.code}:${this.config.width}`;
    }

    // ---------------------------------------------------------------- face

    private drawFace(): void {
        for (const c of this.face.removeChildren()) c.destroy();
        this.drawnFaceFor = this.faceKey();
        const picture = this.assets().faces[this.code];
        if (picture && this.addPicture(this.face, picture)) return;
        this.drawCardFace();
    }

    private drawCardFace(): void {
        const s = this.cardWidth / 100;
        const a = this.assets();
        const { rank, suit } = this.config.card;
        const color = suit === 'H' || suit === 'D' ? a.red : a.black;
        const symbol = SUIT_SYMBOL[suit];
        const isFace = rank === 'J' || rank === 'Q' || rank === 'K';

        this.face.addChild(this.paper(a.paper));
        const style = { fontFamily: 'Georgia, "Times New Roman", serif', fontWeight: '700' as const, fill: color };
        this.face.addChild(this.corner(rank, symbol, style, false), this.corner(rank, symbol, style, true));

        const center = new Text({ text: symbol, style: { ...style, fontSize: (isFace ? 40 : 52) * s } });
        center.anchor.set(0.5);
        this.face.addChild(center);
        if (isFace) {
            const big = new Text({ text: rank, style: { ...style, fontSize: 34 * s } });
            big.anchor.set(0.5);
            big.y = 34 * s;
            this.face.addChild(big);
        }
    }

    private paper(fill: number): Graphics {
        const w = this.cardWidth;
        const h = this.cardHeight;
        const s = w / 100;
        return new Graphics()
            .roundRect(-w / 2 + 2 * s, -h / 2 + 4 * s, w, h, 8 * s)
            .fill({ color: 0x000000, alpha: 0.25 })
            .roundRect(-w / 2, -h / 2, w, h, 8 * s)
            .fill(fill)
            .stroke({ width: Math.max(1, 1.5 * s), color: 0xc9ccd1 });
    }

    private corner(rank: string, symbol: string, style: { fontFamily: string; fontWeight: '700'; fill: number }, rotated: boolean): Container {
        const w = this.cardWidth;
        const h = this.cardHeight;
        const s = w / 100;
        const c = new Container();
        const r = new Text({ text: rank, style: { ...style, fontSize: 22 * s } });
        const su = new Text({ text: symbol, style: { ...style, fontSize: 18 * s } });
        r.anchor.set(0.5, 0);
        su.anchor.set(0.5, 0);
        su.y = r.height - 4 * s;
        c.addChild(r, su);
        if (rotated) {
            c.rotation = Math.PI;
            c.position.set(w / 2 - 14 * s, h / 2 - 6 * s);
        } else c.position.set(-w / 2 + 14 * s, -h / 2 + 6 * s);
        return c;
    }

    // ---------------------------------------------------------------- back

    private drawBack(): void {
        for (const c of this.back.removeChildren()) c.destroy();
        const a = this.assets();
        if (a.back && this.addPicture(this.back, a.back)) return;
        this.back.addChild(this.drawnBack(a));
    }

    private drawnBack(a: PlayingCardAssets): Graphics {
        const w = this.cardWidth;
        const h = this.cardHeight;
        const s = w / 100;
        const r = 8 * s;
        const inset = 7 * s;
        const g = this.paper(a.paper);
        g.roundRect(-w / 2 + inset, -h / 2 + inset, w - inset * 2, h - inset * 2, r * 0.6).fill(a.backColor);
        const step = 12 * s;
        const cols = Math.floor((w - inset * 2) / step);
        const rows = Math.floor((h - inset * 2) / step);
        const ox = -w / 2 + inset + step / 2 + (w - inset * 2 - cols * step) / 2;
        const oy = -h / 2 + inset + step / 2 + (h - inset * 2 - rows * step) / 2;
        const d = step * 0.32;
        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                const cx = ox + x * step;
                const cy = oy + y * step;
                g.poly([cx, cy - d, cx + d, cy, cx, cy + d, cx - d, cy]);
            }
        }
        g.fill({ color: 0xffffff, alpha: 0.18 });
        g.roundRect(-w / 2 + inset, -h / 2 + inset, w - inset * 2, h - inset * 2, r * 0.6).stroke({ width: 2 * s, color: 0xf5b642, alpha: 0.8 });
        return g;
    }

    /** A picture asset scaled to the card. False if it isn't loaded. */
    private addPicture(into: Container, ref: string | Texture): boolean {
        const texture = ref instanceof Texture ? ref : this.context.assets.texture(ref);
        if (!texture) return false;
        const sprite = new Sprite(texture);
        sprite.anchor.set(0.5);
        sprite.width = this.cardWidth;
        sprite.height = this.cardHeight;
        into.addChild(sprite);
        return true;
    }
}
