import { Rectangle, Container } from 'pixi.js';
import { PlayingCard, type PlayingCardAssets, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface DrawRowConfig {
    /** Cards in the row (all face down, all alike). */
    count: number;
    /** Cards can be picked. */
    active: boolean;
    cardWidth: number;
    /** Width the row may take; the cards overlap to fit. */
    maxWidth: number;
    /** Smallest tap zone side (px) – also when the cards overlap. */
    minHit: number;
    assets: Partial<PlayingCardAssets>;
}

export interface DrawRowCommands {
    setCount: number;
    /** Turns picking on / off. */
    setActive: boolean;
}

export interface DrawRowOutput {
    /** The index (0 = leftmost) of the picked card. Sent once; the row locks until `setActive` again. */
    pick: number;
}

const DEFAULTS: DrawRowConfig = { count: 0, active: false, cardWidth: 56, maxWidth: 350, minHit: 44, assets: {} };
const LIFT = 8;
const DIM_ALPHA = 0.85;

/**
 * A row of face-down cards to draw one from (Black Peter): it gets how many cards there are and
 * whether picking is on, and returns the index of the tapped card. Every card is the same back, so
 * nothing shows which one is which. After one pick the row locks until it is activated again.
 * Origin = top-left of a `layoutWidth × layoutHeight` box.
 */
export class DrawRow extends Component<DrawRowConfig, DrawRowCommands, DrawRowOutput> {
    private readonly slots = new Container();
    /** Picking is allowed (set by `active`, cleared by the first pick). */
    private open = false;

    constructor(settings?: Settings<DrawRowConfig>, context?: ComponentContext) {
        super('DrawRow', DEFAULTS, settings, context);
        this.addChild(this.slots);
        this.onCommand('setCount', (count) => this.configure({ count }));
        this.onCommand('setActive', (active) => this.configure({ active }));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.maxWidth;
    }

    get layoutHeight(): number {
        return Math.max(this.cardHeight + LIFT, this.config.minHit);
    }

    /** How many cards are on screen. */
    get cardCount(): number {
        return this.slots.children.length;
    }

    /** Whether a tap would pick now. */
    get isOpen(): boolean {
        return this.open;
    }

    private get cardHeight(): number {
        return (this.config.cardWidth * 7) / 5;
    }

    /** Distance between neighbouring cards: they overlap only as far as the width needs. */
    private get step(): number {
        const { count, cardWidth, maxWidth, minHit } = this.config;
        if (count < 2) return 0;
        return Math.max(Math.min(cardWidth + 6, (maxWidth - cardWidth) / (count - 1)), Math.min(minHit, cardWidth));
    }

    /** Left edge of the first card, so the row sits in the middle of its box. */
    private get startX(): number {
        const { count, cardWidth, maxWidth } = this.config;
        return Math.max(0, (maxWidth - (cardWidth + this.step * Math.max(0, count - 1))) / 2);
    }

    private pick(index: number): void {
        if (!this.open || index < 0 || index >= this.config.count) return;
        this.open = false;
        this.dim(true);
        this.notify('pick', index);
    }

    private dim(on: boolean): void {
        this.slots.alpha = on ? DIM_ALPHA : 1;
        for (const slot of this.slots.children) slot.cursor = on ? 'default' : 'pointer';
    }

    protected render(): void {
        const { count, active, cardWidth, minHit, assets } = this.config;
        for (const child of this.slots.removeChildren()) child.destroy({ children: true });
        const step = this.step;
        const cardHeight = this.cardHeight;
        const hitHeight = Math.max(cardHeight, minHit);
        for (let i = 0; i < count; i++) {
            const slot = new Container();
            const x = this.startX + i * step;
            slot.position.set(x, LIFT);
            const card = this.make(PlayingCard, { card: { rank: '9', suit: 'S' }, faceUp: false, width: cardWidth, interactive: false, assets });
            card.position.set(cardWidth / 2, cardHeight / 2);
            slot.addChild(card);
            // the tap zone reaches to the next card (the last one: its whole card), never under the minimum
            const hitWidth = i === count - 1 ? cardWidth : Math.max(step, minHit);
            slot.hitArea = new Rectangle(0, 0, Math.max(hitWidth, minHit), hitHeight);
            slot.eventMode = 'static';
            slot.on('pointertap', () => this.pick(i));
            this.slots.addChild(slot);
        }
        this.open = active && count > 0;
        this.dim(!this.open);
        this.slots.alpha = this.open ? 1 : count ? DIM_ALPHA : 1;
    }
}
