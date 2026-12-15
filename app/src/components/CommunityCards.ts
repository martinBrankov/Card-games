import { Graphics, Sprite } from 'pixi.js';
import { PlayingCard, cardCode, moveTo, type CardData, type PlayingCardAssets, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface CommunityCardsConfig {
    /** Places in the row (5 in Hold'em and Omaha). */
    slots: number;
    cardWidth: number;
    /** Space between two places, px. */
    gap: number;
    /** Colour of the outlines of the places that are still empty. */
    outline: number;
    assets: Partial<PlayingCardAssets>;
}

export interface CommunityCardsCommands {
    /** The cards on the table, in order. Cards already shown stay, new ones are turned over in their places. */
    setCards: CardData[];
    clear: void;
}

export interface CommunityCardsOutput {
    /** How many cards are on the table now. */
    count: number;
}

const DEFAULTS: CommunityCardsConfig = { slots: 5, cardWidth: 56, gap: 6, outline: 0x7fa58f, assets: {} };
const TURN_MS = 320;
const DROP = -18;

/**
 * The shared cards of a poker table: a row of empty places that fill up with the flop, the turn and the river.
 * Origin = the middle of the row; the cards are centred on it.
 */
export class CommunityCards extends Component<CommunityCardsConfig, CommunityCardsCommands, CommunityCardsOutput> {
    private readonly places = new Graphics();
    private readonly cards = new Map<number, PlayingCard>();

    constructor(settings?: Settings<CommunityCardsConfig>, context?: ComponentContext) {
        super('CommunityCards', DEFAULTS, settings, context);
        this.addChild(this.places);
        this.eventMode = 'none';
        this.onCommand('setCards', (cards) => this.setCards(cards));
        this.onCommand('clear', () => this.setCards([]));
        this.render();
    }

    get count(): number {
        return this.cards.size;
    }

    get layoutWidth(): number {
        const { slots, cardWidth, gap } = this.config;
        return slots * cardWidth + (slots - 1) * gap;
    }

    get layoutHeight(): number {
        return Math.round(this.config.cardWidth * PlayingCard.RATIO);
    }

    private slotX(index: number): number {
        const { cardWidth, gap } = this.config;
        return -this.layoutWidth / 2 + cardWidth / 2 + index * (cardWidth + gap);
    }

    private setCards(cards: readonly CardData[]): void {
        const wanted = cards.slice(0, this.config.slots);
        for (const [index, view] of [...this.cards]) {
            const card = wanted[index];
            if (!card || cardCode(card) !== view.code) {
                view.destroy();
                this.cards.delete(index);
            }
        }
        wanted.forEach((card, index) => {
            if (!this.cards.has(index)) void this.show(index, card);
        });
        this.notify('count', wanted.length);
    }

    private async show(index: number, card: CardData): Promise<void> {
        const view = this.make(PlayingCard, { card, faceUp: false, width: this.config.cardWidth, interactive: false, assets: this.config.assets });
        this.cards.set(index, view);
        this.addChild(view);
        const x = this.slotX(index);
        view.position.set(x, DROP);
        await moveTo(view, this, { x, y: 0 }, { flip: true, duration: TURN_MS });
    }

    /** Outlines of the empty places. */
    protected render(): void {
        const { slots, cardWidth, outline } = this.config;
        const h = this.layoutHeight;
        this.places.clear();
        this.places.removeChildren().forEach(child => child.destroy());
        const ref = this.config.assets.slot;
        const texture = ref ? this.context.assets.texture(ref) : null;
        for (let i = 0; i < slots; i++) {
            if (texture) {
                const slot = new Sprite(texture);
                slot.anchor.set(0.5);
                slot.x = this.slotX(i);
                slot.setSize(cardWidth, h);
                slot.alpha = 0.65;
                this.places.addChild(slot);
                continue;
            }
            this.places.roundRect(this.slotX(i) - cardWidth / 2, -h / 2, cardWidth, h, 6).fill({ color: 0x000000, alpha: 0.18 }).stroke({ width: 1.5, color: outline, alpha: 0.7 });
        }
    }
}
