import { Rectangle, type FederatedPointerEvent, type PointData } from 'pixi.js';
import { cardCode, PlayingCard, ease, moveTo, stopMotion, tween, type CardData, type PlayingCardAssets, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** A card arriving from somewhere on screen (global position), e.g. dealt from the deck. */
export interface IncomingCard {
    card: CardData;
    /** Global point it flies in from. Omit to appear in place. */
    from?: PointData;
    /** Arrives face down and turns over on the way. */
    flip?: boolean;
    /** Stays face down (e.g. the dealer's hole card) until `reveal`. */
    faceDown?: boolean;
    /** Position in the hand (default: at the end). */
    index?: number;
}

/** A card leaving the hand: its data and where it is on screen right now. */
export interface OutgoingCard {
    card: CardData;
    from: PointData;
    rotation: number;
}

export interface HandConfig {
    /** Width available for the fan. */
    maxWidth: number;
    cardWidth: number;
    /** Distance between neighbouring cards as a fraction of the card width (< 1 overlaps them). */
    spread: number;
    /** Total fan angle in degrees. */
    fan: number;
    /** Maximum card width when a fan shares a tight row with other controls. */
    fanLimit?: number;
    /** How much the outer cards drop (px). */
    arc: number;
    selectMode: 'none' | 'single' | 'multi';
    /** Drag sideways to reorder. */
    reorder: boolean;
    /** Drag up this far to play. 0 = off. */
    playDistance: number;
    faceUp: boolean;
    disabled: boolean;
    assets: Partial<PlayingCardAssets>;
}

export interface HandCommands {
    add: IncomingCard;
    setCards: CardData[];
    /** Reconcile a snapshot without rebuilding the fan. Endpoints are global coordinates. */
    sync: { cards: readonly CardData[]; from: PointData; to?: PointData; open?: boolean };
    /** A card in transit between two other seats, hidden unless a public card is supplied. */
    transfer: { from: PointData; to: PointData; card?: CardData; count?: number };
    /** Take a card out (by code "AS"); the hand sends `play` with where it was. */
    play: string;
    /** Take the selected card(s) out and send `play` for each. */
    playSelected: void;
    /** Take every card out and send `play` for each (clearing the table). */
    playAll: void;
    /**
     * The real faces of the face-down cards, in their order: at a table with other people the page learns them only
     * when they are shown.
     */
    setFaces: readonly CardData[];
    /** Turn every face-down card over. */
    reveal: void;
    /** Only these cards (codes) can be tapped; the others are dimmed. null = all. */
    setPlayable: string[] | null;
    clearSelection: void;
    setDisabled: boolean;
    setMaxWidth: number;
    /** Tap to pick one card, several (e.g. cards to lay down) or none. Clears the selection. */
    setSelectMode: HandConfig['selectMode'];
}

export interface HandOutput {
    select: CardData[];
    /** A playable card was tapped (not dragged). */
    tap: CardData;
    /** A card left the hand (dragged up or via `play`) – show it somewhere else. */
    play: OutgoingCard;
    reorder: CardData[];
}

const DEFAULTS: HandConfig = {
    maxWidth: 360,
    spread: 0.62,
    cardWidth: 84,
    fan: 22,
    arc: 14,
    selectMode: 'single',
    reorder: true,
    playDistance: 80,
    faceUp: true,
    disabled: false,
    assets: {},
};

const DRAG_START = 10;
const LIFT = 0.18;
/** Dimmed by tint, not alpha: overlapping cards must not show through each other. */
const DISABLED_TINT = 0xe2e2e2;
const UNPLAYABLE_TINT = 0x7d7d7d;
const NORMAL_TINT = 0xffffff;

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
 * Origin = top-left of a `layoutWidth × layoutHeight` box; the cards sit at its bottom.
 */
export class Hand extends Component<HandConfig, HandCommands, HandOutput> {
    private readonly cards: PlayingCard[] = [];
    private readonly selected = new Set<PlayingCard>();
    private drag: Drag | null = null;
    private disabled: boolean;
    /** Codes of the cards that may be tapped; null = all. */
    private playable: Set<string> | null = null;

    constructor(settings?: Settings<HandConfig>, context?: ComponentContext) {
        super('Hand', DEFAULTS, settings, context);
        this.disabled = this.config.disabled;
        this.sortableChildren = true;
        this.eventMode = 'static';
        this.on('globalpointermove', this.dragMove, this);
        this.on('pointerup', this.dragEnd, this);
        this.on('pointerupoutside', this.dragEnd, this);
        this.registerCommands();
        this.render();
    }

    /** Use another seat's spacing before the first deal. Public reveals still use this hand's data. */
    matchFan(other: Hand): void {
        const { maxWidth, cardWidth, spread, fan, arc } = other.config;
        this.configure({ maxWidth, cardWidth, spread, fan, arc });
    }

    get count(): number {
        return this.cards.length;
    }

    get cardData(): CardData[] {
        return this.cards.map((c) => c.card);
    }

    get layoutWidth(): number {
        return this.config.maxWidth;
    }

    get layoutHeight(): number {
        return Math.ceil(this.cardHeight() * (1 + LIFT) + this.config.arc + 8);
    }

    private registerCommands(): void {
        this.onCommand('add', (c) => this.add(c));
        this.onCommand('sync', (change) => this.sync(change));
        this.onCommand('transfer', (move) => this.transfer(move));
        this.onCommand('setCards', (cards) => this.setCards(cards));
        this.onCommand('play', (code) => {
            const card = this.cards.find((c) => c.code === code) ?? this.unknown(code);
            if (card) this.playCard(card);
        });
        this.onCommand('playSelected', () => [...this.selected].forEach((c) => this.playCard(c)));
        this.onCommand('playAll', () => [...this.cards].forEach((c) => this.playCard(c)));
        this.onCommand('setFaces', (cards) => this.setFaces(cards));
        this.onCommand('reveal', () => this.revealAll());
        this.onCommand('setPlayable', (codes) => this.setPlayable(codes));
        this.onCommand('clearSelection', () => this.clearSelection());
        this.onCommand('setDisabled', (v) => this.setDisabled(v));
        // the same width again (a screen laid out anew) must not restart the cards' moves
        this.onCommand('setMaxWidth', (w) => {
            if (w !== this.config.maxWidth) this.configure({ maxWidth: w });
        });
        this.onCommand('setSelectMode', (mode) => {
            this.clearSelection();
            this.configure({ selectMode: mode });
        });
    }

    // ---------------------------------------------------------------- cards in / out

    private add(incoming: IncomingCard): void {
        const { hidden } = incoming.card;
        const endsFaceUp = incoming.faceDown || hidden ? false : this.config.faceUp;
        const flip = incoming.flip && !hidden;
        const faceUp = flip ? !endsFaceUp : endsFaceUp;
        const card = this.make(PlayingCard, { card: incoming.card, width: this.config.cardWidth, faceUp, assets: this.config.assets });
        card.on('pointerdown', this.dragStart, this);
        card.tint = this.tintOf(card);
        this.addChild(card);
        if (incoming.from) {
            const local = this.toLocal(incoming.from);
            card.position.set(local.x, local.y);
        }
        const index = Math.max(0, Math.min(incoming.index ?? this.cards.length, this.cards.length));
        this.cards.splice(index, 0, card);
        this.arrange(Boolean(incoming.from), flip ? card : undefined);
    }

    /** Center of a specific card, or the fan if a hidden slot is unavailable. */
    cardPoint(data?: CardData): PointData {
        const card = data && this.cards.find((v) => v.code === cardCode(data));
        return card?.getGlobalPosition() ?? this.toGlobal({ x: this.layoutWidth / 2, y: this.layoutHeight / 2 });
    }

    /** Match by occurrence as well as code: a canasta hand may contain the same card twice. */
    private sync({ cards, from, to, open = false }: HandCommands['sync']): void {
        this.drag = null;
        const old = this.cards.splice(0);
        const start = this.toLocal(from);
        this.selected.clear();
        let fresh = 0;
        cards.forEach((data, i) => {
            let index = old.findIndex((v) => v.code === cardCode(data));
            // a hidden card whose made-up face has changed is still the same card
            const other = index < 0 && data.hidden;
            if (other) index = old.findIndex((v) => v.card.hidden && !cards.some((c) => cardCode(c) === v.code));
            const existing = index >= 0 ? old.splice(index, 1)[0] : null;
            if (existing && (other || Boolean(existing.card.hidden) !== Boolean(data.hidden))) this.tell(existing, 'setCard', data);
            if (existing?.isFaceUp && data.hidden) this.tell(existing, 'flip'); // taken in front of everybody, now in the hand
            const view = existing ?? this.make(PlayingCard, { card: data, width: this.config.cardWidth, faceUp: false, assets: this.config.assets });
            if (!existing) {
                this.addChild(view);
                view.position.copyFrom(start);
                view.scale.set(0.7);
                view.on('pointerdown', this.dragStart, this);
                fresh++;
            }
            this.tell(view, 'setSelected', false);
            this.cards.push(view);
            view.zIndex = i;
            view.tint = this.tintOf(view);
            const slot = this.slot(i, cards.length);
            const flip = !view.isFaceUp && !data.hidden && (open || this.config.faceUp);
            void moveTo(view, this, slot, { rotation: slot.rotation, scale: slot.scale, duration: existing ? 235 : 300 + Math.min(fresh, 14) * 16, flip });
        });
        this.updateHitArea();
        old.forEach((view, i) => {
            if (!to) return view.destroy({ children: true });
            this.depart(view, to, i, view.isFaceUp);
        });
    }

    private transfer({ from, to, card, count = 1 }: HandCommands['transfer']): void {
        const start = this.toLocal(from);
        for (let i = 0; i < count; i++) {
            const view = this.make(PlayingCard, { card: card ?? { rank: 'A', suit: 'S' }, width: this.config.cardWidth, faceUp: Boolean(card), interactive: false, assets: this.config.assets });
            this.addChild(view);
            view.position.copyFrom(start);
            this.depart(view, to, i, false);
        }
    }

    private depart(view: PlayingCard, to: PointData, index: number, flip: boolean): void {
        view.eventMode = 'none';
        view.zIndex = 100 + index;
        view.tint = NORMAL_TINT;
        this.tell(view, 'setSelected', false);
        void moveTo(view, this, this.toLocal(to), { duration: 330, delay: Math.min(200, 45 * index), scale: 0.65, flip, easing: ease.inOutQuad })
            .then(() => { if (!view.destroyed) view.destroy({ children: true }); });
    }

    private setCards(cards: CardData[]): void {
        this.drag = null;
        if (this.uiLook.tableLayout && this.cards.length && cards.length && this.config.faceUp && this.config.fan > 0) {
            this.sync({ cards, from: this.cardPoint() });
            return;
        }
        this.cards.length = 0;
        for (const c of this.removeChildren()) c.destroy({ children: true });
        this.selected.clear();
        for (const card of cards) this.add({ card });
    }

    /** Remove a card and tell the world where it was (it is destroyed here). */
    private playCard(card: PlayingCard): void {
        const i = this.cards.indexOf(card);
        if (i === -1) return;
        this.cards.splice(i, 1);
        this.selected.delete(card);
        const out: OutgoingCard = { card: card.card, from: card.getGlobalPosition(), rotation: card.rotation };
        card.destroy({ children: true });
        this.arrange(true);
        this.notify('play', out);
    }

    /** A card played from a face-down hand whose cards are not known here: one of them becomes it. */
    private unknown(code: string): PlayingCard | undefined {
        const card = [...this.cards].reverse().find((c) => (this.config.faceUp ? c.card.hidden : !c.isFaceUp));
        const suit = code.slice(-1) as CardData['suit'];
        if (card) this.tell(card, 'setCard', { rank: code.slice(0, -1) as CardData['rank'], suit });
        return card;
    }

    private setFaces(cards: readonly CardData[]): void {
        const open = new Set(this.cards.filter((c) => c.isFaceUp).map((c) => c.code));
        const faces = cards.filter((c) => !open.has(cardCode(c)));
        this.cards.filter((c) => !c.isFaceUp).forEach((card, i) => faces[i] && this.tell(card, 'setCard', faces[i]));
    }

    private revealAll(): void {
        for (const card of this.cards) if (!card.isFaceUp) this.tell(card, 'flip');
    }

    private clearSelection(): void {
        for (const c of this.selected) this.tell(c, 'setSelected', false);
        this.selected.clear();
        this.notify('select', []);
    }

    private setDisabled(v: boolean): void {
        this.disabled = v;
        if (v) this.cancelDrag();
        this.refreshLooks();
    }

    private setPlayable(codes: string[] | null): void {
        this.playable = codes ? new Set(codes) : null;
        for (const card of [...this.selected]) {
            if (this.isPlayable(card)) continue;
            this.tell(card, 'setSelected', false);
            this.selected.delete(card);
        }
        this.refreshLooks();
    }

    private isPlayable(card: PlayingCard): boolean {
        return !this.playable || this.playable.has(card.code);
    }

    private tintOf(card: PlayingCard): number {
        if (card.card.hidden) return NORMAL_TINT;
        if (!this.isPlayable(card)) return UNPLAYABLE_TINT;
        return this.disabled ? DISABLED_TINT : NORMAL_TINT;
    }

    private refreshLooks(): void {
        for (const card of this.cards) card.tint = this.tintOf(card);
    }

    // ---------------------------------------------------------------- layout

    private updateHitArea() {
        const scale = this.cards.length ? this.slot(0, this.cards.length).scale : 1;
        const extra = Math.max(0, scale - 1) * this.cardHeight();
        this.hitArea = new Rectangle(0, 0, this.config.maxWidth, this.layoutHeight + extra);
    }

    private cardHeight(): number {
        return Math.round(this.config.cardWidth * PlayingCard.RATIO);
    }

    /** Where card `i` of `n` sits (local coordinates). */
    private slot(i: number, n: number): { x: number; y: number; rotation: number; scale: number } {
        const { maxWidth, cardWidth, arc, spread } = this.config;
        const half = (n - 1) / 2;
        // Adapt only face-up fans. Community rows, stock and hidden hands keep their own geometry.
        const adapt = this.uiLook.tableLayout && this.config.faceUp && this.config.fan > 0 && maxWidth >= 280;
        const limit = Math.min(82, this.config.fanLimit ?? 82, cardWidth + 34);
        // Beyond eight cards, use overlap first. Keep both digits and the suit visible.
        const step = adapt ? Math.min(spread, Math.max(0.32, 0.53 - 0.035 * Math.max(0, n - 8))) : spread;
        const width = adapt ? Math.min(limit, (maxWidth - 8) / (1.14 + (n - 1) * step)) : cardWidth;
        const scale = width / cardWidth;
        const spacing = n > 1 ? Math.min(width * step, (maxWidth - width) / (n - 1)) : 0;
        const t = half > 0 ? (i - half) / half : 0; // -1 … 1
        const fan = Math.min((this.config.fan * Math.PI) / 180, n * 0.035);
        return {
            x: maxWidth / 2 + (i - half) * spacing,
            y: this.cardHeight() * LIFT + 4 + this.cardHeight()/2 * Math.max(1, scale) + arc * t * t,
            scale,
            rotation: (t * fan) / 2,
        };
    }

    /** Move every card to its slot. */
    private arrange(animate: boolean, flipCard?: PlayingCard): void {
        this.updateHitArea();
        const n = this.cards.length;
        this.cards.forEach((card, i) => {
            card.zIndex = i;
            if (this.drag?.active && this.drag.card === card) return;
            const s = this.slot(i, n);
            if (animate) void moveTo(card, this, s, { rotation: s.rotation, scale: s.scale, duration: this.uiLook.tableLayout ? 330 : 260, flip: card === flipCard, easing: ease.outQuad });
            else {
                stopMotion(card);
                card.position.set(s.x, s.y);
                card.rotation = s.rotation;
                card.scale.set(s.scale);
            }
        });
    }

    protected render(): void {
        this.updateHitArea();
        if (this.cards.length) this.arrange(true);
    }

    // ---------------------------------------------------------------- input

    private dragStart(e: FederatedPointerEvent): void {
        if (this.disabled || this.drag) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const card = e.currentTarget as PlayingCard;
        const local = this.toLocal(e.global);
        this.drag = { card, pointerId: e.pointerId, start: { x: e.global.x, y: e.global.y }, offset: { x: local.x - card.x, y: local.y - card.y }, active: false, startIndex: this.cards.indexOf(card) };
    }

    private dragMove(e: FederatedPointerEvent): void {
        const d = this.drag;
        if (!d || e.pointerId !== d.pointerId) return;
        if (!d.active && !this.startDrag(d, e)) return;
        const local = this.toLocal(e.global);
        d.card.position.set(local.x - d.offset.x, local.y - d.offset.y);
        if (this.config.reorder) this.reorderUnder(d.card);
    }

    /** Becomes a drag after a few px of movement. */
    private startDrag(d: Drag, e: FederatedPointerEvent): boolean {
        const canDrag = this.config.reorder || this.config.playDistance > 0;
        if (!canDrag || Math.hypot(e.global.x - d.start.x, e.global.y - d.start.y) < DRAG_START) return false;
        d.active = true;
        stopMotion(d.card);
        d.card.zIndex = 1000;
        tween(d.card, { rotation: 0 }, 120);
        const lift = this.uiLook.tableLayout ? Math.min((this.config.fanLimit ?? 82) / this.config.cardWidth, d.card.scale.x * 1.08) : 1.08;
        tween(d.card.scale, { x: lift, y: lift }, 120);
        return true;
    }

    /** Move the dragged card to the slot nearest to it. */
    private reorderUnder(card: PlayingCard): void {
        const n = this.cards.length;
        let best = 0;
        let bestDist = Infinity;
        for (let i = 0; i < n; i++) {
            const dist = Math.abs(this.slot(i, n).x - card.x);
            if (dist < bestDist) [best, bestDist] = [i, dist];
        }
        const current = this.cards.indexOf(card);
        if (best === current) return;
        this.cards.splice(current, 1);
        this.cards.splice(best, 0, card);
        this.arrange(true);
        card.zIndex = 1000;
    }

    private dragEnd(e: FederatedPointerEvent): void {
        const d = this.drag;
        if (!d || e.pointerId !== d.pointerId) return;
        this.drag = null;
        if (!d.active) return this.tapCard(d.card);

        const lifted = d.start.y - e.global.y;
        if (this.config.playDistance > 0 && lifted >= this.config.playDistance) return this.playCard(d.card);

        this.arrange(true);
        if (this.cards.indexOf(d.card) !== d.startIndex) this.notify('reorder', this.cardData);
    }

    private cancelDrag(): void {
        if (!this.drag) return;
        this.drag = null;
        this.arrange(true);
    }

    private tapCard(card: PlayingCard): void {
        if (!this.isPlayable(card)) return;
        this.notify('tap', card.card);
        this.toggleSelect(card);
    }

    private toggleSelect(card: PlayingCard): void {
        if (this.config.selectMode === 'none') return;
        const next = !this.selected.has(card);
        if (this.config.selectMode === 'single') {
            for (const c of this.selected) this.tell(c, 'setSelected', false);
            this.selected.clear();
        }
        if (next) this.selected.add(card);
        else this.selected.delete(card);
        this.tell(card, 'setSelected', next);
        this.notify('select', this.cards.filter((c) => this.selected.has(c)).map((c) => c.card));
    }
}

