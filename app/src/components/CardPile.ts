import { Container, Graphics, Rectangle, type PointData } from 'pixi.js';
import { Badge, Label, PlayingCard, moveTo, stopMotion, type CardData, type PlayingCardAssets, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { deckCards, shuffle, type DeckKind } from './base/decks';

export interface CardPileConfig {
    cards: CardData[];
    /** Deck = face down, discard pile = face up (slightly messy). */
    faceUp: boolean;
    cardWidth: number;
    texts: { label: string };
    showCount: boolean | null;
    tapLabel?: boolean;
    assets: Partial<PlayingCardAssets>;
}

export interface CardPileCommands {
    setCards: CardData[];
    /** Animate the top card of the next discard snapshot, without duplicating it. */
    arriveFrom: PointData;
    /** Take the top card off; the pile sends `drawn` with where it was. */
    draw: void;
    /** A card flies onto the pile from a global point. */
    receive: { card: CardData; from?: PointData; rotation?: number; delay?: number };
}

export interface CardPileOutput {
    /** The top card left the pile from this global point. */
    drawn: { card: CardData; from: PointData };
    /** Tried to draw from an empty pile. */
    empty: void;
    count: number;
    tap: void;
}

const DEFAULTS: CardPileConfig = { cards: [], faceUp: false, cardWidth: 84, texts: { label: '' }, showCount: null, assets: {} };
const MAX_LAYERS = 5;
const LAYER_OFFSET = 1.2;

/** A shuffled deck: all 52 cards, 7 – A (32, Belot) or 9 – A (24, Santase). */
export function shuffledDeck(deck: DeckKind = 'full'): CardData[] {
    return shuffle(deckCards(deck));
}

/** Draw deck (face down) or discard pile (face up). Origin = center of the top card. */
export class CardPile extends Component<CardPileConfig, CardPileCommands, CardPileOutput> {
    private cards: CardData[];
    private arrival: PointData | null = null;
    private revision = 0;
    private readonly tilts: number[] = [];
    private readonly empty = new Graphics();
    private readonly layers = new Container();
    private readonly flying = new Container();
    private readonly badge: Badge;
    private readonly caption: Label;

    constructor(settings?: Settings<CardPileConfig>, context?: ComponentContext) {
        super('CardPile', DEFAULTS, settings, context);
        this.cards = [...this.config.cards];
        this.cards.forEach(() => this.tilts.push(this.randomTilt()));
        this.badge = this.make(Badge, { value: 0, color: this.context.theme.accent, textColor: this.context.theme.onAccent, hideZero: false });
        this.caption = this.make(Label, { texts: { text: this.config.texts.label }, size: 13, color: this.context.theme.muted, anchorX: 0.5 });
        this.addChild(this.empty, this.layers, this.flying, this.badge, this.caption);

        this.eventMode = 'static';
        this.cursor = 'pointer';
        this.on('pointertap', () => this.notify('tap'));
        this.registerCommands();
        this.render();
    }

    get count(): number {
        return this.cards.length;
    }

    get cardHeight(): number {
        return Math.round(this.config.cardWidth * PlayingCard.RATIO);
    }

    get layoutWidth(): number {
        return this.config.cardWidth;
    }

    get layoutHeight(): number {
        return this.cardHeight + (this.config.texts.label ? 28 : 0);
    }

    private registerCommands(): void {
        this.onCommand('arriveFrom', (point) => { this.arrival = point; });
        this.onCommand('setCards', (cards) => {
            this.revision++;
            for (const child of this.flying.removeChildren()) child.destroy({ children: true });
            this.cards = [...cards];
            this.tilts.length = 0;
            this.cards.forEach(() => this.tilts.push(this.randomTilt()));
            this.render();
            const top = this.layers.children[Math.min(cards.length, MAX_LAYERS) - 1];
            if (top && this.arrival) {
                const end = { x: top.x, y: top.y };
                const rotation = top.rotation;
                top.position.copyFrom(this.toLocal(this.arrival));
                top.rotation = 0;
                void moveTo(top, this.layers, end, { duration: 310, rotation });
            }
            this.arrival = null;
            this.notify('count', this.cards.length);
        });
        this.onCommand('draw', () => this.draw());
        this.onCommand('receive', (r) => void this.receive(r.card, r.from, r.rotation, r.delay));
    }

    private draw(): void {
        const card = this.cards.pop();
        this.tilts.pop();
        if (!card) return this.notify('empty');
        const layer = Math.min(this.cards.length, MAX_LAYERS - 1);
        const from = this.toGlobal({ x: -layer * LAYER_OFFSET, y: -layer * LAYER_OFFSET });
        this.render();
        this.notify('count', this.cards.length);
        this.notify('drawn', { card, from });
    }

    /** Fly a card onto the pile, then merge it in. */
    private async receive(card: CardData, from?: PointData, rotation = 0, delay = 0): Promise<void> {
        const revision = this.revision;
        const tilt = this.randomTilt();
        if (from) {
            const flyer = this.make(PlayingCard, { card, width: this.config.cardWidth, faceUp: this.config.faceUp, interactive: false, assets: this.config.assets });
            const local = this.flying.toLocal(from);
            flyer.position.set(local.x, local.y);
            flyer.rotation = rotation;
            this.flying.addChild(flyer);
            const layer = Math.min(this.cards.length, MAX_LAYERS - 1);
            await moveTo(flyer, this.flying, { x: -layer * LAYER_OFFSET, y: -layer * LAYER_OFFSET }, { rotation: tilt, delay, duration: 300 });
            if (!flyer.destroyed) flyer.destroy({ children: true });
            if (this.destroyed || revision !== this.revision) return;
        }
        this.cards.push(card);
        this.tilts.push(tilt);
        this.render();
        this.notify('count', this.cards.length);
    }

    private randomTilt(): number {
        return this.config.faceUp ? (Math.random() - 0.5) * 0.35 : 0;
    }

    // ---------------------------------------------------------------- drawing

    protected render(): void {
        const w = this.config.cardWidth;
        const h = this.cardHeight;
        this.drawEmpty(w, h);
        this.drawLayers();
        this.badge.visible = this.config.showCount ?? !this.config.faceUp;
        this.badge.position.set(w / 2 - 4, -h / 2 - 4);
        this.tell(this.badge, 'setValue', this.cards.length);
        this.caption.y = h / 2 + 8;
        this.hitArea = this.config.tapLabel
            ? new Rectangle(-Math.max(w, 80) / 2, -h / 2 - 12, Math.max(w, 80), this.layoutHeight + 12)
            : new Rectangle(-w / 2, -h / 2, w, h);
    }

    private drawEmpty(w: number, h: number): void {
        const border = this.context.theme.border;
        this.empty
            .clear()
            .roundRect(-w / 2, -h / 2, w, h, 8 * (w / 100))
            .stroke({ width: 2, color: border })
            .roundRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 6)
            .fill({ color: border, alpha: 0.25 });
        this.empty.visible = this.cards.length === 0;
    }

    /** Reuses a few PlayingCards for the visible layers (cheap even while dealing fast). */
    private drawLayers(): void {
        const n = this.cards.length;
        const shown = Math.min(n, MAX_LAYERS);
        while (this.layers.children.length < shown) {
            this.layers.addChild(this.make(PlayingCard, { width: this.config.cardWidth, faceUp: this.config.faceUp, interactive: false, assets: this.config.assets }));
        }
        this.layers.children.forEach((child, k) => {
            const card = child as PlayingCard;
            stopMotion(card);
            card.visible = k < shown;
            if (!card.visible) return;
            const idx = n - shown + k;
            if (this.config.faceUp && card.code !== `${this.cards[idx].rank}${this.cards[idx].suit}`) this.tell(card, 'setCard', this.cards[idx]);
            card.position.set(-k * LAYER_OFFSET, -k * LAYER_OFFSET);
            card.rotation = this.tilts[idx] ?? 0;
        });
    }
}
