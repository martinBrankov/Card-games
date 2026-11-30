import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { PlayingCard, RANKS, SUITS, type CardData, type Rank } from '../PlayingCard';
import { Badge } from '../Badge';
import { theme } from '../theme';
import { moveTo } from './motion';

export interface CardPileOptions {
    cards?: CardData[];
    /** Deck = face down (default), discard pile = face up. */
    faceUp?: boolean;
    /** Default 84. */
    cardWidth?: number;
    /** Text under the pile. */
    label?: string;
    /** Card count badge. Default true for face-down piles. */
    showCount?: boolean;
    onTap?: (pile: CardPile) => void;
}

const MAX_LAYERS = 5;

/**
 * A pile of cards: draw deck (face down) or discard pile (face up, slightly messy).
 * Origin = center of the top card.
 */
export class CardPile extends Container {
    onTap?: (pile: CardPile) => void;

    readonly cardWidth: number;
    readonly cardHeight: number;
    readonly faceUp: boolean;
    private data: CardData[];
    private readonly tilt: number[] = [];
    private readonly layers = new Container();
    private readonly empty = new Graphics();
    private readonly badge: Badge | null;
    private readonly caption: Text | null;

    constructor(options: CardPileOptions = {}) {
        super({ label: options.faceUp ? 'DiscardPile' : 'Deck' });
        this.cardWidth = options.cardWidth ?? 84;
        this.cardHeight = Math.round(this.cardWidth * PlayingCard.RATIO);
        this.faceUp = options.faceUp ?? false;
        this.data = [...(options.cards ?? [])];
        this.data.forEach(() => this.tilt.push(this.randomTilt()));
        this.onTap = options.onTap;

        const w = this.cardWidth;
        const h = this.cardHeight;
        this.empty
            .roundRect(-w / 2, -h / 2, w, h, 8 * (w / 100))
            .stroke({ width: 2, color: theme.border })
            .roundRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 6)
            .fill({ color: theme.border, alpha: 0.25 });

        this.badge = options.showCount ?? !this.faceUp ? new Badge({ value: 0, color: theme.accent, textColor: theme.onAccent, hideZero: false }) : null;
        this.caption = options.label
            ? new Text({ text: options.label, style: { fontFamily: theme.font, fontSize: 13, fill: theme.muted } })
            : null;
        if (this.caption) {
            this.caption.anchor.set(0.5, 0);
            this.caption.y = h / 2 + 8;
        }

        this.addChild(this.empty, this.layers);
        if (this.badge) {
            this.badge.position.set(w / 2 - 4, -h / 2 - 4);
            this.addChild(this.badge);
        }
        if (this.caption) this.addChild(this.caption);

        this.hitArea = new Rectangle(-w / 2, -h / 2, w, h);
        this.eventMode = 'static';
        this.cursor = 'pointer';
        this.on('pointertap', () => this.onTap?.(this));
        this.redraw();
    }

    /** A shuffled deck: 52 cards, or from a given rank list (e.g. 7–A for Belot = 32 cards). */
    static shuffledDeck(ranks: readonly Rank[] = RANKS): CardData[] {
        const deck: CardData[] = [];
        for (const suit of SUITS) for (const rank of ranks) deck.push({ rank, suit });
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        return deck;
    }

    get count(): number {
        return this.data.length;
    }

    get cards(): CardData[] {
        return [...this.data];
    }

    get top(): CardData | undefined {
        return this.data[this.data.length - 1];
    }

    get layoutWidth(): number {
        return this.cardWidth;
    }

    get layoutHeight(): number {
        return this.cardHeight + (this.caption ? 28 : 0);
    }

    setCards(cards: CardData[]): void {
        this.data = [...cards];
        this.tilt.length = 0;
        this.data.forEach(() => this.tilt.push(this.randomTilt()));
        this.redraw();
    }

    push(card: CardData): void {
        this.data.push(card);
        this.tilt.push(this.randomTilt());
        this.redraw();
    }

    pop(): CardData | undefined {
        const c = this.data.pop();
        this.tilt.pop();
        this.redraw();
        return c;
    }

    /**
     * Take the top card off as a PlayingCard placed exactly over the pile
     * (a child of the pile) – ready to be animated somewhere with moveTo() / hand.add().
     */
    draw(): PlayingCard | null {
        const tilt = this.tilt[this.tilt.length - 1] ?? 0;
        const data = this.pop();
        if (!data) return null;
        const layer = Math.min(this.data.length, MAX_LAYERS - 1);
        const card = new PlayingCard({ ...data, width: this.cardWidth, faceUp: this.faceUp });
        card.position.set(-layer * 1.2, -layer * 1.2);
        card.rotation = this.faceUp ? tilt : 0;
        this.addChild(card);
        return card;
    }

    /** Fly a card onto this pile, then merge it in (the PlayingCard is destroyed). */
    async receive(card: PlayingCard, options: { delay?: number } = {}): Promise<void> {
        const layer = Math.min(this.data.length, MAX_LAYERS - 1);
        const tilt = this.randomTilt();
        const flip = card.faceUp !== this.faceUp;
        await moveTo(card, this, { x: -layer * 1.2, y: -layer * 1.2 }, { rotation: this.faceUp ? tilt : 0, scale: 1, flip, delay: options.delay });
        const data = card.card;
        card.destroy({ children: true });
        this.data.push(data);
        this.tilt.push(tilt);
        this.redraw();
    }

    private randomTilt(): number {
        return this.faceUp ? (Math.random() - 0.5) * 0.35 : 0;
    }

    /** Reuses a few PlayingCards for the visible layers (cheap even while dealing fast). */
    private redraw(): void {
        const n = this.data.length;
        this.empty.visible = n === 0;
        const shown = Math.min(n, MAX_LAYERS);
        while (this.layers.children.length < shown) {
            const card = new PlayingCard({ rank: 'A', suit: 'S', width: this.cardWidth, faceUp: this.faceUp });
            card.eventMode = 'none';
            this.layers.addChild(card);
        }
        this.layers.children.forEach((child, k) => {
            const card = child as PlayingCard;
            card.visible = k < shown;
            if (!card.visible) return;
            const idx = n - shown + k;
            const data = this.data[idx];
            if (this.faceUp) {
                const cur = card.card;
                if (cur.rank !== data.rank || cur.suit !== data.suit) card.setCard(data);
            }
            card.position.set(-k * 1.2, -k * 1.2);
            card.rotation = this.faceUp ? this.tilt[idx] : 0;
        });
        if (this.badge) this.badge.value = n;
    }
}
