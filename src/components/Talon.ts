import type { PointData } from 'pixi.js';
import { PlayingCard, ease, moveTo, tween, type CardData, type PlayingCardAssets, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { CardPile } from './CardPile';

export interface TalonConfig {
    cardWidth: number;
    texts: { label: string };
    assets: Partial<PlayingCardAssets>;
}

export interface TalonCommands {
    /** Face-down stock (last = top) and the turned-up trump under it. */
    setCards: { stock: CardData[]; trump: CardData | null };
    /** Top card leaves (`drawn`); when the stock is empty, the trump leaves. */
    draw: void;
    /** The top card of the stock turns face up and goes under the stock as trump. */
    turnTrump: void;
    /** Turn the trump face down: the talon is closed. */
    close: void;
    /** A new trump comes in (e.g. the 9 of trumps); the old one leaves via `swapped`. */
    swapTrump: { card: CardData; from?: PointData };
}

export interface TalonOutput {
    drawn: { card: CardData; from: PointData };
    swapped: { card: CardData; from: PointData };
    /** Cards left, trump included. */
    count: number;
}

const DEFAULTS: TalonConfig = { cardWidth: 60, texts: { label: '' }, assets: {} };

const QUARTER_TURN = Math.PI / 2;
const MOVE_MS = 320;

/**
 * The talon of Santase / Belot: a face-down stock with the trump card turned up across
 * its bottom. Origin = center of the stock's top card.
 */
export class Talon extends Component<TalonConfig, TalonCommands, TalonOutput> {
    private readonly stock: CardPile;
    private trumpCard: CardData | null = null;
    private trumpView: PlayingCard | null = null;
    private closed = false;
    /** The next card the stock hands out becomes the trump. */
    private turningTrump = false;

    constructor(settings?: Settings<TalonConfig>, context?: ComponentContext) {
        super('Talon', DEFAULTS, settings, context);
        this.stock = this.make(CardPile, { faceUp: false, cardWidth: this.config.cardWidth, texts: { label: this.config.texts.label }, showCount: true, assets: this.config.assets });
        this.addChild(this.stock);
        this.listen(this.stock.output.on('drawn'), ({ card, from }) => this.onStockDrawn(card, from));
        this.registerCommands();
        this.render();
    }

    get count(): number {
        return this.stock.count + (this.trumpCard ? 1 : 0);
    }

    get trump(): CardData | null {
        return this.trumpCard;
    }

    get layoutWidth(): number {
        return this.config.cardWidth * 1.9;
    }

    get layoutHeight(): number {
        return this.stock.layoutHeight;
    }

    private registerCommands(): void {
        this.onCommand('setCards', ({ stock, trump }) => this.setCards(stock, trump));
        this.onCommand('draw', () => this.draw());
        this.onCommand('turnTrump', () => this.turnTrump());
        this.onCommand('close', () => this.close());
        this.onCommand('swapTrump', ({ card, from }) => this.swapTrump(card, from));
    }

    private setCards(stock: CardData[], trump: CardData | null): void {
        this.closed = false;
        this.tell(this.stock, 'setCards', stock);
        this.showTrump(trump);
        this.notify('count', this.count);
    }

    private draw(): void {
        if (this.stock.count > 0) return this.tell(this.stock, 'draw');
        const trump = this.trumpCard;
        if (!trump || !this.trumpView) return;
        const from = this.trumpView.getGlobalPosition();
        this.showTrump(null);
        this.notify('count', this.count);
        this.notify('drawn', { card: trump, from });
    }

    private turnTrump(): void {
        if (this.stock.count === 0) return;
        this.turningTrump = true;
        this.tell(this.stock, 'draw');
    }

    private onStockDrawn(card: CardData, from: PointData): void {
        if (!this.turningTrump) {
            this.notify('count', this.count);
            this.notify('drawn', { card, from });
            return;
        }
        this.turningTrump = false;
        this.showTrump(card, from, true);
        this.notify('count', this.count);
    }

    private close(): void {
        if (this.closed || !this.trumpView) return;
        this.closed = true;
        this.tell(this.trumpView, 'flip');
    }

    private swapTrump(card: CardData, from?: PointData): void {
        const old = this.trumpCard;
        const oldFrom = this.trumpView?.getGlobalPosition();
        this.showTrump(card, from, false);
        if (old && oldFrom) this.notify('swapped', { card: old, from: oldFrom });
    }

    /** Put a card across the bottom of the stock (animated from `from`). null = no trump. */
    private showTrump(card: CardData | null, from?: PointData, turnOver = false): void {
        this.trumpView?.destroy({ children: true });
        this.trumpView = null;
        this.trumpCard = card;
        if (!card) return;

        const view = this.make(PlayingCard, { card, width: this.config.cardWidth, faceUp: !turnOver, interactive: false, assets: this.config.assets });
        this.trumpView = view;
        this.addChildAt(view, 0);
        const spot = this.trumpSpot();
        if (!from) {
            view.position.set(spot.x, spot.y);
            view.rotation = QUARTER_TURN;
            view.scale.set(0.8);
            tween(view.scale, { x: 1, y: 1 }, 200, ease.outBack);
            return;
        }
        const local = this.toLocal(from);
        view.position.set(local.x, local.y);
        void moveTo(view, this, spot, { rotation: QUARTER_TURN, flip: turnOver, duration: MOVE_MS });
    }

    /** The trump sticks out to the right of the stock. */
    private trumpSpot(): PointData {
        return { x: this.config.cardWidth * 0.62, y: 0 };
    }

    protected render(): void {
        this.trumpView?.position.set(this.trumpSpot().x, this.trumpSpot().y);
    }
}
