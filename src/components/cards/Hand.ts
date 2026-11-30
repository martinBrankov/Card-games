import { Container, Rectangle, type FederatedPointerEvent, type PointData } from 'pixi.js';
import { PlayingCard, type CardData } from '../PlayingCard';
import { ease, tween } from '../../utils/tween';
import { moveTo, reparent, stopMotion } from './motion';

export interface HandOptions {
    /** Width available for the fan. Default 360. */
    maxWidth?: number;
    /** Card width. Default 84. */
    cardWidth?: number;
    /** Total fan angle in degrees. Default 22. */
    fan?: number;
    /** How much the outer cards drop (px). Default 14. */
    arc?: number;
    /** Tap to select: none, one card or many. Default 'single'. */
    selectMode?: 'none' | 'single' | 'multi';
    /** Drag sideways to reorder. Default true. */
    reorder?: boolean;
    /** Drag a card up this many px to play it. 0 = off. Default 80. */
    playDistance?: number;
    /** Cards are face up. Default true. */
    faceUp?: boolean;
    onSelect?: (selected: PlayingCard[], hand: Hand) => void;
    /** A card was played (dragged up). Return false to send it back. The card is no longer in `cards`. */
    onPlay?: (card: PlayingCard, hand: Hand) => boolean | void;
    onReorder?: (cards: PlayingCard[], hand: Hand) => void;
}

interface Drag {
    card: PlayingCard;
    pointerId: number;
    start: PointData;
    offset: PointData;
    active: boolean;
    startIndex: number;
}

/**
 * The player's cards in a fan. Tap to select, drag sideways to reorder, drag up to play.
 * Origin is the top-left of a box `layoutWidth × layoutHeight`; cards sit at its bottom.
 */
export class Hand extends Container {
    onSelect?: HandOptions['onSelect'];
    onPlay?: HandOptions['onPlay'];
    onReorder?: HandOptions['onReorder'];

    readonly cards: PlayingCard[] = [];
    readonly cardWidth: number;
    readonly cardHeight: number;
    selectMode: 'none' | 'single' | 'multi';
    reorder: boolean;
    playDistance: number;

    private maxWidth: number;
    private readonly fan: number;
    private readonly arc: number;
    private readonly faceUp: boolean;
    private drag: Drag | null = null;
    private _disabled = false;

    constructor(options: HandOptions = {}) {
        super({ label: 'Hand' });
        this.maxWidth = options.maxWidth ?? 360;
        this.cardWidth = options.cardWidth ?? 84;
        this.cardHeight = Math.round(this.cardWidth * PlayingCard.RATIO);
        this.fan = ((options.fan ?? 22) * Math.PI) / 180;
        this.arc = options.arc ?? 14;
        this.selectMode = options.selectMode ?? 'single';
        this.reorder = options.reorder ?? true;
        this.playDistance = options.playDistance ?? 80;
        this.faceUp = options.faceUp ?? true;
        this.onSelect = options.onSelect;
        this.onPlay = options.onPlay;
        this.onReorder = options.onReorder;

        this.sortableChildren = true;
        this.eventMode = 'static';
        this.on('globalpointermove', this.dragMove, this);
        this.on('pointerup', this.dragEnd, this);
        this.on('pointerupoutside', this.dragEnd, this);
        this.updateHitArea();
    }

    get layoutWidth(): number {
        return this.maxWidth;
    }

    /** Cards + room for the selected lift. */
    get layoutHeight(): number {
        return Math.ceil(this.cardHeight * 1.18 + this.arc + 8);
    }

    get selected(): PlayingCard[] {
        return this.cards.filter((c) => c.selected);
    }

    get disabled(): boolean {
        return this._disabled;
    }

    /** No selecting / dragging (e.g. not your turn). */
    set disabled(v: boolean) {
        this._disabled = v;
        if (v) this.cancelDrag();
        for (const c of this.cards) c.alpha = v ? 0.75 : 1;
    }

    setMaxWidth(w: number): void {
        this.maxWidth = w;
        this.updateHitArea();
        this.layout(false);
    }

    /**
     * Add a card. Pass a PlayingCard that is somewhere else on screen (e.g. just drawn from the deck)
     * and it flies into the hand; or pass CardData to create one in place.
     */
    add(card: PlayingCard | CardData, options: { index?: number; animate?: boolean; flip?: boolean } = {}): PlayingCard {
        const pc = card instanceof PlayingCard ? card : new PlayingCard({ ...card, width: this.cardWidth, faceUp: this.faceUp });
        const index = Math.max(0, Math.min(options.index ?? this.cards.length, this.cards.length));
        if (pc.parent) reparent(pc, this);
        else this.addChild(pc);
        pc.onTap = undefined;
        pc.on('pointerdown', this.dragStart, this);
        this.cards.splice(index, 0, pc);
        pc.alpha = this._disabled ? 0.75 : 1;
        this.layout(options.animate ?? true, options.flip && pc.faceUp !== this.faceUp ? pc : undefined);
        return pc;
    }

    /** Replace all cards (no animation). */
    setCards(cards: CardData[]): void {
        this.clear();
        for (const c of cards) this.add(c, { animate: false });
        this.layout(false);
    }

    /** Take a card out of the hand. It stays on screen where it is (caller moves / destroys it). */
    remove(card: PlayingCard): PlayingCard {
        const i = this.cards.indexOf(card);
        if (i === -1) return card;
        this.cards.splice(i, 1);
        card.off('pointerdown', this.dragStart, this);
        card.selected = false;
        card.zIndex = 0;
        this.layout(true);
        return card;
    }

    clear(): void {
        for (const c of this.cards.splice(0)) c.destroy({ children: true });
    }

    clearSelection(): void {
        for (const c of this.cards) c.selected = false;
        this.onSelect?.([], this);
    }

    /** Where card `i` of `n` sits (local coordinates). */
    slot(i: number, n = this.cards.length): { x: number; y: number; rotation: number } {
        const half = (n - 1) / 2;
        const spacing = n > 1 ? Math.min(this.cardWidth * 0.62, (this.maxWidth - this.cardWidth) / (n - 1)) : 0;
        const t = half > 0 ? (i - half) / half : 0; // -1 … 1
        const fan = Math.min(this.fan, n * 0.035); // few cards → less fan
        return {
            x: this.maxWidth / 2 + (i - half) * spacing,
            y: this.cardHeight * 0.18 + 4 + this.cardHeight / 2 + this.arc * t * t,
            rotation: (t * fan) / 2,
        };
    }

    /** Move every card to its slot. */
    layout(animate = true, flipCard?: PlayingCard): void {
        const n = this.cards.length;
        this.cards.forEach((card, i) => {
            card.zIndex = i;
            if (this.drag?.active && this.drag.card === card) return;
            const s = this.slot(i, n);
            if (animate) void moveTo(card, this, s, { rotation: s.rotation, scale: 1, duration: 260, flip: card === flipCard, easing: ease.outQuad });
            else {
                stopMotion(card);
                card.position.set(s.x, s.y);
                card.rotation = s.rotation;
                card.scale.set(1);
            }
        });
    }

    // ---------------------------------------------------------------- input

    private dragStart(e: FederatedPointerEvent): void {
        if (this._disabled || this.drag) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const card = e.currentTarget as PlayingCard;
        const local = this.toLocal(e.global);
        this.drag = {
            card,
            pointerId: e.pointerId,
            start: { x: e.global.x, y: e.global.y },
            offset: { x: local.x - card.x, y: local.y - card.y },
            active: false,
            startIndex: this.cards.indexOf(card),
        };
    }

    private dragMove(e: FederatedPointerEvent): void {
        const d = this.drag;
        if (!d || e.pointerId !== d.pointerId) return;
        const dx = e.global.x - d.start.x;
        const dy = e.global.y - d.start.y;
        const canDrag = this.reorder || this.playDistance > 0;
        if (!d.active) {
            if (!canDrag || Math.hypot(dx, dy) < 10) return;
            d.active = true;
            stopMotion(d.card);
            d.card.zIndex = 1000;
            tween(d.card, { rotation: 0 }, 120);
            tween(d.card.scale, { x: 1.08, y: 1.08 }, 120);
        }

        const local = this.toLocal(e.global);
        d.card.position.set(local.x - d.offset.x, local.y - d.offset.y);

        if (this.reorder) {
            // nearest slot to the finger → new index
            const n = this.cards.length;
            let best = 0;
            let bestD = Infinity;
            for (let i = 0; i < n; i++) {
                const dist = Math.abs(this.slot(i, n).x - d.card.x);
                if (dist < bestD) {
                    bestD = dist;
                    best = i;
                }
            }
            const cur = this.cards.indexOf(d.card);
            if (best !== cur) {
                this.cards.splice(cur, 1);
                this.cards.splice(best, 0, d.card);
                this.layout(true);
                d.card.zIndex = 1000;
            }
        }
    }

    private dragEnd(e: FederatedPointerEvent): void {
        const d = this.drag;
        if (!d || e.pointerId !== d.pointerId) return;
        this.drag = null;

        if (!d.active) {
            this.tapCard(d.card);
            return;
        }

        const lifted = d.start.y - e.global.y;
        if (this.playDistance > 0 && lifted >= this.playDistance && this.onPlay) {
            const index = this.cards.indexOf(d.card);
            this.remove(d.card);
            d.card.scale.set(1.08);
            if (this.onPlay(d.card, this) === false && !d.card.destroyed) {
                this.add(d.card, { index }); // back to where it was
            }
            return;
        }

        const index = this.cards.indexOf(d.card);
        this.layout(true);
        if (index !== d.startIndex) this.onReorder?.([...this.cards], this);
    }

    private cancelDrag(): void {
        if (!this.drag) return;
        this.drag = null;
        this.layout(true);
    }

    private tapCard(card: PlayingCard): void {
        if (this.selectMode === 'none') return;
        const next = !card.selected;
        if (this.selectMode === 'single') for (const c of this.cards) if (c !== card) c.selected = false;
        card.selected = next;
        this.onSelect?.(this.selected, this);
    }

    private updateHitArea(): void {
        // So globalpointermove keeps coming while dragging outside the cards
        this.hitArea = new Rectangle(0, 0, this.maxWidth, this.layoutHeight);
    }
}
