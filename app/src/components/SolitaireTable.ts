import { Container, Graphics, Rectangle, Sprite, Text, type FederatedPointerEvent } from 'pixi.js';
import { PlayingCard, ease, moveTo, tween, wait, type CardData, type PlayingCardAssets, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** One card on the table: its own id (two decks may hold two of a card), what it is, which side is up. */
export interface SolitaireCard {
    id: string;
    card: CardData;
    faceUp: boolean;
    /** Shown darker (a card that cannot be taken yet). */
    dim?: boolean;
}

/**
 * A pile of cards where the game puts it: the stock, the waste, a foundation, a column. Its cards bottom → top.
 * `fan`: `none` = squared (only the top shows), `down` = a column (each card a step lower: face-down cards a small
 * step, face-up ones a bigger one; a long column is squeezed to end above `bottom`), `right` = the top `spread` cards
 * in a row to the right (a waste drawn by three).
 */
export interface SolitairePile {
    id: string;
    /** Top-left corner of its first card, px. */
    x: number;
    y: number;
    fan?: 'none' | 'down' | 'right';
    spread?: number;
    /** This pile's step between fanned cards instead of the table's (a `right` row), px. */
    step?: number;
    /** An empty place shows its outline with this mark („A“, „K“, „↻“); null = nothing at all. */
    mark?: string | null;
    /** Only the top card can be picked (the waste, a foundation); else any face-up card with those above it. */
    topOnly?: boolean;
    /** A column ends above this, px (default: the table's height). */
    bottom?: number;
    cards: SolitaireCard[];
}

/** A card of a pile: `index` from the bottom; -1 = the empty place of the pile. */
export interface SolitaireSpot {
    pile: string;
    index: number;
}

export interface SolitaireTableAssets {
    /** Card faces and back (as `PlayingCard`). */
    cards: Partial<PlayingCardAssets>;
    /** The picture of an empty place (null = an outline drawn). */
    slot: string | null;
    /** The outline and mark of an empty place, the glow of a hint. */
    slotColor: number;
    markColor: number;
    glow: number;
}

export interface SolitaireTableConfig {
    width: number;
    height: number;
    cardWidth: number;
    /** The steps of a `down` column (face-down, face-up cards) and of a `right` row, px. */
    step: { hidden: number; shown: number; right: number };
    assets: Partial<SolitaireTableAssets>;
}

export interface SolitaireTableCommands {
    /** The piles as they are now: cards known by id slide (and turn over) to their new places, new ones appear there. */
    setPiles: SolitairePile[];
    /** A new deal: every card starts on the first pile's place, face down, and flies to its place one after the other. */
    deal: SolitairePile[];
    /** A move to show: the card (with those above it) and the pile it can go to glow for a moment; null = none. */
    setHint: { from: SolitaireSpot; to: string } | null;
    /** A card that cannot go: it shakes. */
    shake: SolitaireSpot;
    /** A chosen card (a pair's first in Пирамида) keeps a ring until this is null. */
    setSelected: SolitaireSpot | null;
    /** Every card jumps once, one after the other (a won game). */
    celebrate: void;
}

export interface SolitaireTableOutput {
    /** A short tap on a card or an empty place. */
    tap: SolitaireSpot;
    /** Cards dragged from `pile` / `index` (with those above them) and let go over pile `to` (null = over none). */
    drop: SolitaireSpot & { to: string | null };
}

const ASSETS: SolitaireTableAssets = { cards: {}, slot: null, slotColor: 0xe8cf86, markColor: 0xe8cf86, glow: 0xffd36a };
const DEFAULTS: SolitaireTableConfig = { width: 388, height: 560, cardWidth: 50, step: { hidden: 7, shown: 21, right: 15 }, assets: {} };

/** A press that moves less than this is a tap, px. */
const TAP_SLOP = 7;
const MOVE_MS = 190;
const DEAL_MS = 260;
const DEAL_GAP_MS = 22;
const FLIP_MS = 220;
const HINT_MS = 1700;
/** Lifted cards are drawn over everything. */
const Z = { lifted: 10000, moving: 5000, pile: 100 };

interface Place {
    x: number;
    y: number;
    z: number;
}

interface Drag {
    spot: SolitaireSpot;
    views: PlayingCard[];
    /** Where the press began (table px) and the lifted cards' places then. */
    start: { x: number; y: number };
    from: { x: number; y: number }[];
    moved: boolean;
}

/**
 * A patience table: the piles the game lays out (stock, waste, foundations, columns), each card a `PlayingCard`.
 * It knows no rules – it shows the piles it is given, turns a short press into `tap` and a drag of a card (with
 * the cards above it in a column) into `drop` over the pile it was let go on; the game answers with `setPiles`
 * (the cards slide there) or not at all (they slide back). `deal` flies a new deal out of the stock, `setHint`
 * shows a move, `shake` refuses one, `celebrate` ends a won game. Origin = top-left.
 */
export class SolitaireTable extends Component<SolitaireTableConfig, SolitaireTableCommands, SolitaireTableOutput> {
    private readonly slots = new Container();
    private readonly glow = new Graphics();
    private readonly layer = new Container();
    /** The ring of the chosen card, over the cards. */
    private readonly ring = new Graphics();
    private selected: SolitaireSpot | null = null;
    private readonly views = new Map<string, PlayingCard>();
    private piles: SolitairePile[] = [];
    /** Where each card is laid out (table px, its top-left) and its pile / index. */
    private places = new Map<string, Place & SolitaireSpot>();
    private drag: Drag | null = null;
    /** Counts `setPiles` / `deal`: a drop the game did not answer slides the cards back. */
    private version = 0;
    private shownKey = '';
    /** Cards sliding back from a refused drop (a shake would pull them off their way). */
    private readonly sliding = new Set<PlayingCard>();
    private hintTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(settings?: Settings<SolitaireTableConfig>, context?: ComponentContext) {
        super('SolitaireTable', DEFAULTS, settings, context);
        this.layer.sortableChildren = true;
        this.addChild(this.slots, this.glow, this.layer, this.ring);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.onDown(e));
        this.on('globalpointermove', (e: FederatedPointerEvent) => this.onMove(e));
        this.on('pointerup', () => this.onUp());
        this.on('pointerupoutside', () => this.onUp());
        this.onCommand('setPiles', (piles) => this.setPiles(piles, false));
        this.onCommand('deal', (piles) => this.setPiles(piles, true));
        this.onCommand('setHint', (hint) => this.setHint(hint));
        this.onCommand('shake', (spot) => this.shake(spot));
        this.onCommand('setSelected', (spot) => {
            this.selected = spot;
            this.drawRing();
        });
        this.onCommand('celebrate', () => void this.celebrate());
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    get cardHeight(): number {
        return Math.round(this.config.cardWidth * PlayingCard.RATIO);
    }

    protected render(): void {
        this.hitArea = new Rectangle(0, 0, this.config.width, this.config.height);
        this.drawSlots();
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        if (this.hintTimer) clearTimeout(this.hintTimer);
        super.destroy(options);
    }

    private assets(): SolitaireTableAssets {
        return { ...ASSETS, ...this.config.assets };
    }

    // ---------------------------------------------------------------- piles

    private setPiles(piles: SolitairePile[], deal: boolean): void {
        // the same piles again (the game shows every state): nothing moves, a hint stays
        const key = JSON.stringify(piles);
        if (!deal && key === this.shownKey) return;
        this.shownKey = key;
        this.version++;
        this.endDrag();
        this.setHint(null);
        this.piles = piles;
        this.places = this.layout(piles);
        this.drawSlots();
        if (deal) {
            for (const view of this.views.values()) view.destroy();
            this.views.clear();
        }
        const alive = new Set<string>();
        const origin = piles[0] ? { x: piles[0].x, y: piles[0].y } : { x: 0, y: 0 };
        let order = 0;
        for (const pile of piles) {
            for (const card of pile.cards) {
                alive.add(card.id);
                const place = this.places.get(card.id)!;
                let view = this.views.get(card.id);
                if (!view) {
                    view = this.make(PlayingCard, { card: card.card, faceUp: deal ? false : card.faceUp, width: this.config.cardWidth, interactive: false, assets: this.assets().cards });
                    view.eventMode = 'none';
                    this.views.set(card.id, view);
                    this.layer.addChild(view);
                    const start = deal ? origin : place;
                    view.position.set(start.x + this.config.cardWidth / 2, start.y + this.cardHeight / 2);
                }
                view.tint = card.dim ? 0x9a9a9a : 0xffffff;
                // the stock's own cards stay put in a deal; the others leave it one after the other
                const leaves = deal && (place.x !== origin.x || place.y !== origin.y);
                this.send(view, card, place, leaves ? order++ * DEAL_GAP_MS : 0, deal);
            }
        }
        for (const [id, view] of this.views) {
            if (alive.has(id)) continue;
            view.destroy();
            this.views.delete(id);
        }
        this.drawRing();
    }

    /** The chosen card's ring where that card is laid out (none when it is gone). */
    private drawRing(): void {
        this.ring.clear();
        const spot = this.selected;
        const pile = spot ? this.pile(spot.pile) : undefined;
        const card = pile && spot ? pile.cards[spot.index] : undefined;
        const place = card ? this.places.get(card.id) : undefined;
        if (!place) return;
        const w = this.config.cardWidth;
        this.ring
            .roundRect(place.x - 2.5, place.y - 2.5, w + 5, this.cardHeight + 5, w * 0.13)
            .fill({ color: this.assets().glow, alpha: 0.16 })
            .stroke({ width: 3, color: this.assets().glow, alpha: 1 });
    }

    /** A card to its place: slides there (over the others while it moves) and turns over if its side changed. */
    private send(view: PlayingCard, card: SolitaireCard, place: Place, delay: number, deal: boolean): void {
        const x = place.x + this.config.cardWidth / 2;
        const y = place.y + this.cardHeight / 2;
        const turn = view.isFaceUp !== card.faceUp;
        const still = Math.hypot(view.x - x, view.y - y) < 0.5;
        if (still && !turn) {
            view.zIndex = place.z;
            return;
        }
        view.zIndex = Z.moving + place.z;
        const duration = deal ? DEAL_MS : MOVE_MS;
        void moveTo(view, this.layer, { x, y }, { duration, delay, easing: ease.outQuad }).then(() => {
            if (!view.destroyed && this.places.get(this.idOf(view) ?? '')?.z === place.z) view.zIndex = place.z;
        });
        if (turn)
            void wait(delay + (deal ? duration * 0.6 : 0)).then(async () => {
                if (!view.destroyed && view.isFaceUp !== card.faceUp) await view.flip(FLIP_MS);
            });
    }

    private idOf(view: PlayingCard): string | undefined {
        for (const [id, v] of this.views) if (v === view) return id;
        return undefined;
    }

    /** Every card's place: the steps of each pile's fan, a column squeezed to end above its bottom. */
    private layout(piles: SolitairePile[]): Map<string, Place & SolitaireSpot> {
        const places = new Map<string, Place & SolitaireSpot>();
        const { step } = this.config;
        piles.forEach((pile, p) => {
            const n = pile.cards.length;
            const fan = pile.fan ?? 'none';
            let dx = 0;
            let dy = 0;
            if (fan === 'down') {
                const steps = pile.cards.slice(0, -1).map((c) => (c.faceUp ? step.shown : step.hidden));
                const room = (pile.bottom ?? this.config.height) - pile.y - this.cardHeight;
                const total = steps.reduce((a, b) => a + b, 0);
                const k = total > room && total > 0 ? Math.max(0.2, room / total) : 1;
                pile.cards.forEach((card, i) => {
                    places.set(card.id, { x: pile.x, y: pile.y + dy, z: Z.pile * p + i, pile: pile.id, index: i });
                    dy += (steps[i] ?? 0) * k;
                });
                return;
            }
            const spread = fan === 'right' ? Math.max(1, pile.spread ?? 3) : 1;
            pile.cards.forEach((card, i) => {
                const fanned = Math.max(0, i - (n - spread));
                dx = fan === 'right' ? fanned * (pile.step ?? step.right) : 0;
                places.set(card.id, { x: pile.x + dx, y: pile.y, z: Z.pile * p + i, pile: pile.id, index: i });
            });
        });
        return places;
    }

    /** The outlines (or pictures) of the places, with their marks. */
    private drawSlots(): void {
        for (const child of this.slots.removeChildren()) child.destroy();
        const a = this.assets();
        const w = this.config.cardWidth;
        const h = this.cardHeight;
        const picture = this.loadedTexture(a.slot);
        const g = new Graphics();
        this.slots.addChild(g);
        for (const pile of this.piles) {
            if (pile.mark === null) continue;
            if (picture) {
                const sprite = new Sprite(picture);
                sprite.position.set(pile.x, pile.y);
                sprite.width = w;
                sprite.height = h;
                this.slots.addChild(sprite);
            } else {
                g.roundRect(pile.x + 1, pile.y + 1, w - 2, h - 2, w * 0.1)
                    .fill({ color: 0x000000, alpha: 0.18 })
                    .stroke({ width: 1.5, color: a.slotColor, alpha: 0.55 });
            }
            if (pile.mark) {
                const mark = new Text({ text: pile.mark, style: { fontFamily: 'Georgia, serif', fontWeight: '700', fontSize: w * 0.42, fill: a.markColor } });
                mark.anchor.set(0.5);
                mark.alpha = 0.6;
                mark.position.set(pile.x + w / 2, pile.y + h / 2);
                this.slots.addChild(mark);
            }
        }
    }

    // ---------------------------------------------------------------- hint, shake, celebrate

    private setHint(hint: { from: SolitaireSpot; to: string } | null): void {
        if (this.hintTimer) clearTimeout(this.hintTimer);
        this.hintTimer = null;
        this.glow.clear();
        if (!hint) return;
        const color = this.assets().glow;
        const w = this.config.cardWidth;
        const h = this.cardHeight;
        const ring = (x: number, y: number, height: number) =>
            this.glow
                .roundRect(x - 3, y - 3, w + 6, height + 6, w * 0.14)
                .fill({ color, alpha: 0.18 })
                .stroke({ width: 3, color, alpha: 0.95 });
        const from = this.pile(hint.from.pile);
        if (from && hint.from.index >= 0) {
            const first = this.places.get(from.cards[hint.from.index]?.id ?? '');
            const last = this.places.get(from.cards[from.cards.length - 1]?.id ?? '');
            if (first && last) ring(first.x, first.y, last.y - first.y + h);
        }
        const to = this.pile(hint.to);
        if (to) {
            const top = to.cards.length ? this.places.get(to.cards[to.cards.length - 1].id) : null;
            ring(top?.x ?? to.x, top?.y ?? to.y, h);
        }
        this.hintTimer = setTimeout(() => {
            this.hintTimer = null;
            if (!this.destroyed) this.glow.clear();
        }, HINT_MS);
    }

    private shake(spot: SolitaireSpot): void {
        for (const view of this.liftable(spot)) {
            if (this.sliding.has(view)) continue;
            const x = view.x;
            void (async () => {
                await tween(view, { x: x + 6 }, 50, ease.outQuad).done;
                if (!view.destroyed) await tween(view, { x: x - 6 }, 90, ease.inOutQuad).done;
                if (!view.destroyed) await tween(view, { x }, 60, ease.outQuad).done;
            })();
        }
    }

    private async celebrate(): Promise<void> {
        // the last cards land first; each jumps from its laid-out place
        await wait(MOVE_MS + 60);
        if (this.destroyed) return;
        const entries = [...this.views.entries()].map(([id, view]) => ({ view, place: this.places.get(id) })).sort((a, b) => (a.place?.z ?? 0) - (b.place?.z ?? 0));
        for (const [i, { view, place }] of entries.entries()) {
            const y = place ? place.y + this.cardHeight / 2 : view.y;
            void wait(i * 18).then(async () => {
                if (view.destroyed) return;
                await tween(view, { y: y - 14 }, 140, ease.outQuad).done;
                if (!view.destroyed) await tween(view, { y }, 220, ease.outBack).done;
            });
        }
    }

    // ---------------------------------------------------------------- pointer

    private pile(id: string): SolitairePile | undefined {
        return this.piles.find((p) => p.id === id);
    }

    /** The card (or empty place) under a point: the top-most card whose face covers it (later piles lie over earlier ones). */
    private spotAt(x: number, y: number): SolitaireSpot | null {
        const w = this.config.cardWidth;
        const h = this.cardHeight;
        for (const pile of [...this.piles].reverse()) {
            for (let i = pile.cards.length - 1; i >= 0; i--) {
                const place = this.places.get(pile.cards[i].id);
                if (place && x >= place.x && x <= place.x + w && y >= place.y && y <= place.y + h) return { pile: pile.id, index: i };
            }
            if (!pile.cards.length && pile.mark !== null && x >= pile.x && x <= pile.x + w && y >= pile.y && y <= pile.y + h) return { pile: pile.id, index: -1 };
        }
        return null;
    }

    /** The cards a press on a spot lifts: that face-up card and those above it (the top one only in a `topOnly` pile). */
    private liftable(spot: SolitaireSpot): PlayingCard[] {
        const pile = this.pile(spot.pile);
        if (!pile || spot.index < 0) return [];
        const card = pile.cards[spot.index];
        if (!card?.faceUp) return [];
        if ((pile.topOnly || (pile.fan ?? 'none') !== 'down') && spot.index !== pile.cards.length - 1) return [];
        return pile.cards
            .slice(spot.index)
            .map((c) => this.views.get(c.id))
            .filter((v): v is PlayingCard => !!v);
    }

    private onDown(e: FederatedPointerEvent): void {
        if (this.drag) return;
        const pt = this.toLocal(e.global);
        const spot = this.spotAt(pt.x, pt.y);
        if (!spot) return;
        const views = this.liftable(spot);
        this.drag = { spot, views, start: { x: pt.x, y: pt.y }, from: views.map((v) => ({ x: v.x, y: v.y })), moved: false };
    }

    private onMove(e: FederatedPointerEvent): void {
        const drag = this.drag;
        if (!drag || !drag.views.length) return;
        const pt = this.toLocal(e.global);
        const dx = pt.x - drag.start.x;
        const dy = pt.y - drag.start.y;
        if (!drag.moved && Math.hypot(dx, dy) < TAP_SLOP) return;
        if (!drag.moved) {
            drag.moved = true;
            this.setHint(null);
        }
        drag.views.forEach((view, i) => {
            view.zIndex = Z.lifted + i;
            view.position.set(drag.from[i].x + dx, drag.from[i].y + dy);
        });
    }

    private onUp(): void {
        const drag = this.drag;
        if (!drag) return;
        this.drag = null;
        if (!drag.moved) {
            this.notify('tap', drag.spot);
            return;
        }
        const version = this.version;
        this.notify('drop', { ...drag.spot, to: this.dropTarget(drag) });
        // (a refused drop leaves the piles as they were: `setPiles` with the same piles does nothing)
        // the game did not take the move: the cards go back
        if (this.version === version) this.slideBack(drag);
    }

    /** The pile the lifted cards overlap most (not their own). */
    private dropTarget(drag: Drag): string | null {
        const top = drag.views[0];
        const w = this.config.cardWidth;
        const h = this.cardHeight;
        const box = { x: top.x - w / 2, y: top.y - h / 2 };
        let best: string | null = null;
        let most = w * h * 0.12;
        for (const pile of this.piles) {
            // an empty place without an outline is no target; a card on it is (a pair's other card in Пирамида)
            if (pile.id === drag.spot.pile || (pile.mark === null && !pile.cards.length)) continue;
            const last = pile.cards.length ? this.places.get(pile.cards[pile.cards.length - 1].id) : null;
            const x = last?.x ?? pile.x;
            const y = last?.y ?? pile.y;
            const overlap = Math.max(0, Math.min(box.x + w, x + w) - Math.max(box.x, x)) * Math.max(0, Math.min(box.y + h, y + h) - Math.max(box.y, y));
            if (overlap > most) {
                most = overlap;
                best = pile.id;
            }
        }
        return best;
    }

    private slideBack(drag: Drag): void {
        drag.views.forEach((view, i) => {
            if (view.destroyed) return;
            const id = this.idOf(view);
            const place = id ? this.places.get(id) : undefined;
            this.sliding.add(view);
            void moveTo(view, this.layer, drag.from[i], { duration: MOVE_MS }).then(() => {
                this.sliding.delete(view);
                if (!view.destroyed && place) view.zIndex = place.z;
            });
        });
    }

    /** A drag cut short (new piles came): its cards are laid out again by `setPiles`. */
    private endDrag(): void {
        this.drag = null;
    }
}
