import { Container, Graphics, Text } from 'pixi.js';
import { ease, tween } from '../utils/tween';

export type Suit = 'S' | 'H' | 'D' | 'C';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export interface CardData {
    rank: Rank;
    suit: Suit;
}

export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
export const RANKS: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

const SUIT_SYMBOL: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RED = 0xc62828;
const BLACK = 0x1b1f24;

export interface PlayingCardOptions extends CardData {
    faceUp?: boolean;
    /** Card width in px; height keeps the 5:7 ratio. Default 100. */
    width?: number;
    onTap?: (card: PlayingCard) => void;
}

/**
 * A single playing card. Origin is the card's center, so it rotates / flips around the middle.
 *
 * - `flip()` – animated turn-over
 * - `selected` – lifts the card (e.g. chosen in hand)
 */
export class PlayingCard extends Container {
    static readonly RATIO = 1.4;

    onTap?: (card: PlayingCard) => void;

    readonly cardWidth: number;
    readonly cardHeight: number;

    /** Moves for lift / flip, so the outer position stays under layout control. */
    private readonly body = new Container();
    private readonly face = new Container();
    private readonly back = new Graphics();
    private data: CardData;
    private _faceUp: boolean;
    private _selected = false;
    private flipping = false;

    constructor(options: PlayingCardOptions) {
        super({ label: `Card:${options.rank}${options.suit}` });
        this.cardWidth = options.width ?? 100;
        this.cardHeight = Math.round(this.cardWidth * PlayingCard.RATIO);
        this.data = { rank: options.rank, suit: options.suit };
        this._faceUp = options.faceUp ?? true;
        this.onTap = options.onTap;

        this.body.addChild(this.face, this.back);
        this.addChild(this.body);

        this.drawBack();
        this.drawFace();
        this.syncSides();

        this.eventMode = 'static';
        this.cursor = 'pointer';
        this.on('pointertap', () => this.onTap?.(this));
    }

    get card(): CardData {
        return { ...this.data };
    }

    setCard(card: CardData): void {
        this.data = { ...card };
        this.label = `Card:${card.rank}${card.suit}`;
        this.drawFace();
    }

    get faceUp(): boolean {
        return this._faceUp;
    }

    /** Instant change. Use {@link flip} for the animation. */
    set faceUp(value: boolean) {
        this._faceUp = value;
        this.syncSides();
    }

    get selected(): boolean {
        return this._selected;
    }

    set selected(value: boolean) {
        if (value === this._selected) return;
        this._selected = value;
        tween(this.body, { y: value ? -this.cardHeight * 0.15 : 0 }, 140, ease.outQuad);
    }

    /** Animated turn-over. Resolves when done. Ignored while already flipping. */
    async flip(duration = 260): Promise<void> {
        if (this.flipping) return;
        this.flipping = true;
        const half = duration / 2;
        await tween(this.body.scale, { x: 0 }, half, ease.inQuad).done;
        this.faceUp = !this._faceUp;
        await tween(this.body.scale, { x: 1 }, half, ease.outQuad).done;
        this.flipping = false;
    }

    // ------------------------------------------------------------------ drawing

    private syncSides(): void {
        this.face.visible = this._faceUp;
        this.back.visible = !this._faceUp;
    }

    private drawFace(): void {
        for (const child of this.face.removeChildren()) child.destroy();

        const w = this.cardWidth;
        const h = this.cardHeight;
        const s = w / 100;
        const r = 8 * s;
        const color = this.data.suit === 'H' || this.data.suit === 'D' ? RED : BLACK;
        const symbol = SUIT_SYMBOL[this.data.suit];

        const bg = new Graphics()
            .roundRect(-w / 2 + 2 * s, -h / 2 + 4 * s, w, h, r)
            .fill({ color: 0x000000, alpha: 0.25 }) // shadow
            .roundRect(-w / 2, -h / 2, w, h, r)
            .fill(0xfdfdf8)
            .stroke({ width: Math.max(1, 1.5 * s), color: 0xc9ccd1 });
        this.face.addChild(bg);

        const cornerStyle = { fontFamily: 'Georgia, "Times New Roman", serif', fontWeight: '700' as const, fill: color };

        const corner = (rotated: boolean) => {
            const c = new Container();
            const rank = new Text({ text: this.data.rank, style: { ...cornerStyle, fontSize: 22 * s } });
            const suit = new Text({ text: symbol, style: { ...cornerStyle, fontSize: 18 * s } });
            rank.anchor.set(0.5, 0);
            suit.anchor.set(0.5, 0);
            suit.y = rank.height - 4 * s;
            c.addChild(rank, suit);
            c.position.set(-w / 2 + 14 * s, -h / 2 + 6 * s);
            if (rotated) {
                c.rotation = Math.PI;
                c.position.set(w / 2 - 14 * s, h / 2 - 6 * s);
            }
            return c;
        };
        this.face.addChild(corner(false), corner(true));

        const center = new Text({
            text: symbol,
            style: { ...cornerStyle, fontSize: (this.isFaceCard() ? 40 : 52) * s },
        });
        center.anchor.set(0.5);
        this.face.addChild(center);

        if (this.isFaceCard()) {
            const big = new Text({ text: this.data.rank, style: { ...cornerStyle, fontSize: 34 * s } });
            big.anchor.set(0.5);
            big.y = 34 * s;
            this.face.addChild(big);
        }
    }

    private drawBack(): void {
        const w = this.cardWidth;
        const h = this.cardHeight;
        const s = w / 100;
        const r = 8 * s;
        const inset = 7 * s;
        const g = this.back.clear();

        g.roundRect(-w / 2 + 2 * s, -h / 2 + 4 * s, w, h, r).fill({ color: 0x000000, alpha: 0.25 });
        g.roundRect(-w / 2, -h / 2, w, h, r).fill(0xfdfdf8).stroke({ width: Math.max(1, 1.5 * s), color: 0xc9ccd1 });
        g.roundRect(-w / 2 + inset, -h / 2 + inset, w - inset * 2, h - inset * 2, r * 0.6).fill(0x23447a);

        // diamond lattice
        const step = 12 * s;
        const left = -w / 2 + inset + step / 2;
        const top = -h / 2 + inset + step / 2;
        const cols = Math.floor((w - inset * 2) / step);
        const rows = Math.floor((h - inset * 2) / step);
        const d = step * 0.32;
        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                const cx = left + x * step + ((w - inset * 2) - cols * step) / 2;
                const cy = top + y * step + ((h - inset * 2) - rows * step) / 2;
                g.poly([cx, cy - d, cx + d, cy, cx, cy + d, cx - d, cy]);
            }
        }
        g.fill({ color: 0xffffff, alpha: 0.18 });
        g.roundRect(-w / 2 + inset, -h / 2 + inset, w - inset * 2, h - inset * 2, r * 0.6).stroke({
            width: 2 * s,
            color: 0xf5b642,
            alpha: 0.8,
        });
    }

    private isFaceCard(): boolean {
        return this.data.rank === 'J' || this.data.rank === 'Q' || this.data.rank === 'K';
    }
}
