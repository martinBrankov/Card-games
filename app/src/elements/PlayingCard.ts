import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { Element, type Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { halo } from './base/halo';
import { ease, tween } from './base/tween';

import type { Suit } from './base/suits';
export { SUITS, type Suit } from './base/suits';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export interface CardData {
    rank: Rank;
    suit: Suit;
}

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
    /** Game-specific cards whose internal code also exists in the themed deck. */
    specialFaces?: Record<string, string | Texture>;
    red: number;
    black: number;
    paper: number;
    backColor: number;
    /** 'simple': one big suit in the middle. 'classic': pips like a printed deck, framed court cards. */
    style: 'simple' | 'classic' | 'largeIndex';
    /** Edge line around the card. */
    border: number;
    /** Panel color of J / Q / K in the classic style. */
    court: number;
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
    setGlow: number | null;
}

export interface PlayingCardOutput {
    tap: CardData;
    flipped: boolean;
}

const DEFAULTS: PlayingCardConfig = { card: { rank: 'A', suit: 'S' }, faceUp: true, width: 100, interactive: true, assets: {} };

const DRAWN: PlayingCardAssets = {
    back: null,
    faces: {},
    red: 0xc62828,
    black: 0x1b1f24,
    paper: 0xfdfdf8,
    backColor: 0x23447a,
    style: 'simple',
    border: 0xc9ccd1,
    court: 0xf1dfa8,
};

type CardTextStyle = { fontFamily: string; fontWeight: '700'; fill: number };

/** Pip positions of the classic number cards, on a 100 × 140 card (origin = center). */
const PIPS: Partial<Record<Rank, [number, number][]>> = {
    '2': [[0, -40], [0, 40]],
    '3': [[0, -40], [0, 0], [0, 40]],
    '4': [[-18, -40], [18, -40], [-18, 40], [18, 40]],
    '5': [[-18, -40], [18, -40], [0, 0], [-18, 40], [18, 40]],
    '6': [[-18, -40], [18, -40], [-18, 0], [18, 0], [-18, 40], [18, 40]],
    '7': [[-18, -40], [18, -40], [0, -20], [-18, 0], [18, 0], [-18, 40], [18, 40]],
    '8': [[-18, -40], [18, -40], [0, -20], [-18, 0], [18, 0], [0, 20], [-18, 40], [18, 40]],
    '9': [[-18, -42], [18, -42], [-18, -14], [18, -14], [0, 0], [-18, 14], [18, 14], [-18, 42], [18, 42]],
    '10': [[-18, -42], [18, -42], [0, -28], [-18, -14], [18, -14], [-18, 14], [18, 14], [0, 28], [-18, 42], [18, 42]],
};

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
    private light?: Graphics;
    private highlight: number | null = null;
    private flipping = false;
    private drawnFaceFor = '';
    private exposedHeight?: number;

    /** A covered solitaire card shows only its index, without a clipped second rank. */
    setExposedHeight(height?: number): void {
        if (this.exposedHeight === height) return;
        this.exposedHeight = height;
        this.drawnFaceFor = '';
        if (this.faceUp) this.render();
    }

    constructor(settings?: Settings<PlayingCardConfig>, context?: ElementContext) {
        super('PlayingCard', DEFAULTS, settings, context);
        this.faceUp = this.config.faceUp;
        this.body.addChild(this.face, this.back);
        this.addChild(this.body);
        this.on('pointertap', () => this.notify('tap', this.card));

        this.onCommand('setCard', (card) => this.configure({ card }));
        this.onCommand('setFaceUp', (v) => this.setFaceUp(v));
        this.onCommand('flip', (ms) => void this.flip(ms ?? undefined));
        this.onCommand('setGlow', (color) => {
            this.highlight = color;
            this.drawLight();
        });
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
        this.drawLight();
        tween(this.body, { y: v ? -this.cardHeight * 0.15 : 0 }, 140, ease.outQuad);
    }

    /** Inside the moving body so lifting, turning and rotating the card carry its glow. */
    private drawLight(): void {
        const color = this.highlight ?? (this.selected ? this.context.theme.accent : null);
        this.light?.clear();
        if (color === null) return;
        if (!this.light) {
            this.light = new Graphics();
            this.light.eventMode = 'none';
            this.body.addChildAt(this.light, 0);
        }
        const w = this.cardWidth, h = this.cardHeight;
        halo(this.light, color, -w / 2, -h / 2, w, h, w * 0.1);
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
        // Narrow solitaire columns need a readable index even with a themed deck.
        if (this.config.assets.style === 'largeIndex') return this.drawLargeIndex();
        const picture = this.config.assets.specialFaces?.[this.code]
            ?? this.uiLook.table?.deck.get(this.code)
            ?? this.assets().faces[this.code];
        if (picture && this.addPicture(this.face, picture)) return;
        this.drawCardFace();
    }

    /** Keep both marks in the exposed strip and repeat them on the uncovered card. */
    private drawLargeIndex(): void {
        const { rank, suit } = this.config.card;
        const a = this.assets();
        const fill = suit === 'H' || suit === 'D' ? a.red : a.black;
        const w = this.cardWidth;
        const h = this.cardHeight;
        this.face.addChild(this.paper(a.paper, a.border));
        const mark = (value: string, x: number, y: number, size: number, maxWidth: number) => {
            const label = new Text({
                text: value, resolution: 3,
                style: { fontFamily: 'Arial, sans-serif', fontWeight: 'bold', fontSize: w * size, fill },
            });
            label.anchor.set(0.5);
            label.scale.x = Math.min(1, w * maxWidth / label.width);
            label.position.set(w * x, h * y);
            this.face.addChild(label);
        };
        if (this.exposedHeight !== undefined && this.exposedHeight < h * 0.56) {
            // In very tall columns the rank and suit share one line.
            const y = -0.5 + this.exposedHeight / (2 * h);
            const size = Math.min(0.5, this.exposedHeight / w);
            mark(rank, -0.26, y, size, 0.38);
            mark(SUIT_SYMBOL[suit], 0.19, y, size, 0.39);
            return;
        }
        mark(rank, -0.285, -0.31, 0.49, 0.35);
        mark(SUIT_SYMBOL[suit], -0.285, -0.065, 0.46, 0.34);
        if (this.exposedHeight !== undefined) return;
        mark(rank, 0.165, -0.10, 0.66, 0.55);
        mark(SUIT_SYMBOL[suit], 0.165, 0.25, 0.70, 0.56);
    }

    private drawCardFace(): void {
        const a = this.assets();
        const { rank, suit } = this.config.card;
        const color = suit === 'H' || suit === 'D' ? a.red : a.black;
        const symbol = SUIT_SYMBOL[suit];
        const style = { fontFamily: 'Georgia, "Times New Roman", serif', fontWeight: '700' as const, fill: color };

        this.face.addChild(this.paper(a.paper, a.border));
        this.face.addChild(this.corner(rank, symbol, style, false), this.corner(rank, symbol, style, true));
        if (a.style === 'classic') this.drawClassicMiddle(rank, symbol, style, a);
        else this.drawSimpleMiddle(rank, symbol, style);
    }

    /** One big suit; J / Q / K also get their letter. */
    private drawSimpleMiddle(rank: Rank, symbol: string, style: CardTextStyle): void {
        const s = this.cardWidth / 100;
        const isCourt = rank === 'J' || rank === 'Q' || rank === 'K';
        this.face.addChild(this.text(symbol, style, (isCourt ? 40 : 52) * s, 0, 0));
        if (isCourt) this.face.addChild(this.text(rank, style, 34 * s, 0, 34 * s));
    }

    /** Pips like a printed deck; aces get one large suit; J / Q / K a framed, double-headed panel. */
    private drawClassicMiddle(rank: Rank, symbol: string, style: CardTextStyle, a: PlayingCardAssets): void {
        const s = this.cardWidth / 100;
        if (rank === 'A') return void this.face.addChild(this.text(symbol, style, 64 * s, 0, 0));
        const pips = PIPS[rank];
        if (pips) {
            for (const [x, y] of pips) this.face.addChild(this.text(symbol, style, 20 * s, x * s, y * s, y > 0));
            return;
        }
        this.face.addChild(this.courtPanel(rank, symbol, style, a));
    }

    private courtPanel(rank: Rank, symbol: string, style: CardTextStyle, a: PlayingCardAssets): Container {
        const s = this.cardWidth / 100;
        const w = 58 * s;
        const h = 104 * s;
        const panel = new Container();
        const frame = new Graphics()
            .roundRect(-w / 2, -h / 2, w, h, 6 * s)
            .fill(a.court)
            .stroke({ width: Math.max(1, 1.6 * s), color: style.fill });
        panel.addChild(frame);
        for (const flipped of [false, true]) {
            const half = new Container();
            half.addChild(this.crown(rank, style.fill, s), this.text(rank, style, 26 * s, -8 * s, -20 * s), this.text(symbol, style, 18 * s, 14 * s, -20 * s));
            if (flipped) half.rotation = Math.PI;
            panel.addChild(half);
        }
        return panel;
    }

    /** A small headpiece: crown (K), tiara (Q), cap (J). */
    private crown(rank: Rank, color: number, s: number): Graphics {
        const g = new Graphics();
        const y = -40 * s;
        if (rank === 'K') g.poly([-12 * s, y + 8 * s, -12 * s, y - 2 * s, -6 * s, y + 3 * s, 0, y - 5 * s, 6 * s, y + 3 * s, 12 * s, y - 2 * s, 12 * s, y + 8 * s]);
        else if (rank === 'Q') g.poly([-11 * s, y + 8 * s, -8 * s, y, 0, y + 4 * s, 8 * s, y, 11 * s, y + 8 * s]).circle(0, y - 1 * s, 2.5 * s);
        else g.ellipse(0, y + 4 * s, 11 * s, 5 * s).rect(-11 * s, y + 4 * s, 22 * s, 4 * s);
        return g.fill({ color, alpha: 0.85 });
    }

    private text(value: string, style: CardTextStyle, size: number, x: number, y: number, upsideDown = false): Text {
        const t = new Text({ text: value, style: { ...style, fontSize: size } });
        t.anchor.set(0.5);
        t.position.set(x, y);
        if (upsideDown) t.rotation = Math.PI;
        return t;
    }

    private paper(fill: number, border = DRAWN.border): Graphics {
        const w = this.cardWidth;
        const h = this.cardHeight;
        const s = w / 100;
        return new Graphics()
            .roundRect(-w / 2 + 2 * s, -h / 2 + 4 * s, w, h, 8 * s)
            .fill({ color: 0x000000, alpha: 0.25 })
            .roundRect(-w / 2, -h / 2, w, h, 8 * s)
            .fill(fill)
            .stroke({ width: Math.max(1, 1.5 * s), color: border });
    }

    private corner(rank: string, symbol: string, style: CardTextStyle, rotated: boolean): Container {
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
        const back = this.uiLook.table?.deck.get('back') ?? a.back;
        if (back && this.addPicture(this.back, back)) return;
        this.back.addChild(this.drawnBack(a));
    }

    private drawnBack(a: PlayingCardAssets): Graphics {
        const w = this.cardWidth;
        const h = this.cardHeight;
        const s = w / 100;
        const r = 8 * s;
        const inset = 7 * s;
        const g = this.paper(a.paper, a.border);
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
        const w = this.cardWidth;
        const h = this.cardHeight;
        const s = w / 100;
        const shadow = new Graphics().roundRect(-w / 2 + 2 * s, -h / 2 + 4 * s, w, h, 8 * s).fill({ color: 0x000000, alpha: 0.25 });
        const sprite = new Sprite(texture);
        sprite.anchor.set(0.5);
        sprite.width = w;
        sprite.height = h;
        into.addChild(shadow, sprite);
        return true;
    }
}
