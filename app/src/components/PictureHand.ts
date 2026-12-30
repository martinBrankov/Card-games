import { Container, Graphics, Rectangle, type FederatedPointerEvent, type FederatedWheelEvent, type PointData } from 'pixi.js';
import { PictureCard, ease, moveTo, stopMotion, tween, type PictureCardAssets, type PictureCardData, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** A picture card arriving in the hand, e.g. drawn from the pile (global point). */
export interface IncomingPictureCard {
    card: PictureCardData;
    from?: PointData;
    /** Arrives face down and turns over on the way. */
    flip?: boolean;
}

/** A picture card leaving the hand and where it was on screen. */
export interface OutgoingPictureCard {
    card: PictureCardData;
    from: PointData;
}

export interface PictureHandConfig {
    /** Width of the visible strip; longer hands scroll sideways. */
    maxWidth: number;
    cardWidth: number;
    /** Height / width of a card. */
    ratio: number;
    /** Distance between neighbouring cards as a fraction of the card width (< 1 overlaps them). */
    spread: number;
    /** Playable cards rise by this much (px). */
    lift: number;
    /** Colour of the outline on playable cards; null = the theme accent. */
    outline: number | null;
    disabled: boolean;
    assets: Partial<PictureCardAssets>;
}

export interface PictureHandCommands {
    setCards: PictureCardData[];
    add: IncomingPictureCard;
    /** Take the card with this id out; the hand sends `play` with where it was. */
    play: string;
    /** Ids that may be tapped get an outline and rise; null = all tappable, none marked; [] = none. */
    setPlayable: string[] | null;
    /** No taps (and no marks) – e.g. while a bot moves or a dialog is open. Scrolling still works. */
    setDisabled: boolean;
    setMaxWidth: number;
}

export interface PictureHandOutput {
    /** A playable card was tapped (not dragged). */
    tap: PictureCardData;
    /** A card left the hand via `play`. */
    play: OutgoingPictureCard;
}

const DEFAULTS: PictureHandConfig = { maxWidth: 340, cardWidth: 64, ratio: 1.4, spread: 0.78, lift: 10, outline: null, disabled: false, assets: {} };
/** Below this movement a press is a tap, above it a scroll. */
const DRAG_START = 8;
const DIM_TINT = 0x8a8a8a;
const NORMAL_TINT = 0xffffff;
const BAR_HEIGHT = 4;
const BAR_GAP = 6;
const OUTLINE_ROOM = 4;

interface Press {
    pointerId: number;
    x: number;
    scroll: number;
    card: PictureCard | null;
    moved: boolean;
}

/**
 * A player's picture cards in one row (cards with any keys, e.g. „Руни“).
 * Tap a card to play it; when the row is wider than `maxWidth` it scrolls sideways (drag or wheel),
 * so the first and the last card can always be reached. Playable cards get an outline and rise.
 * Origin = top-left of a `layoutWidth × layoutHeight` box.
 */
export class PictureHand extends Component<PictureHandConfig, PictureHandCommands, PictureHandOutput> {
    private readonly cards: PictureCard[] = [];
    private readonly viewport = new Container();
    private readonly strip = new Container();
    private readonly clip = new Graphics();
    private readonly bar = new Graphics();
    private playable: Set<string> | null = null;
    private disabled: boolean;
    private scroll = 0;
    private press: Press | null = null;

    constructor(settings?: Settings<PictureHandConfig>, context?: ComponentContext) {
        super('PictureHand', DEFAULTS, settings, context);
        this.disabled = this.config.disabled;
        this.viewport.addChild(this.strip, this.clip);
        this.viewport.mask = this.clip;
        this.addChild(this.viewport, this.bar);
        this.eventMode = 'static';
        this.on('pointerdown', this.pressStart, this);
        this.on('globalpointermove', this.pressMove, this);
        this.on('pointerup', this.pressEnd, this);
        this.on('pointerupoutside', this.pressEnd, this);
        this.on('wheel', this.wheel, this);
        this.registerCommands();
        this.render();
    }

    get count(): number {
        return this.cards.length;
    }

    get cardData(): PictureCardData[] {
        return this.cards.map((c) => c.card);
    }

    /** Can the row scroll (wider than the strip)? */
    get scrollable(): boolean {
        return this.maxScroll() > 0;
    }

    get layoutWidth(): number {
        return this.config.maxWidth;
    }

    get layoutHeight(): number {
        return this.rowHeight() + BAR_GAP + BAR_HEIGHT;
    }

    private registerCommands(): void {
        this.onCommand('setCards', (cards) => this.setCards(cards));
        this.onCommand('add', (incoming) => this.add(incoming));
        this.onCommand('play', (id) => {
            const card = this.cards.find((c) => c.card.id === id) ?? this.cards.find((c) => c.card.hidden);
            if (card) this.playCard(card);
        });
        this.onCommand('setPlayable', (ids) => {
            this.playable = ids ? new Set(ids) : null;
            this.arrange(true);
        });
        this.onCommand('setDisabled', (v) => {
            this.disabled = v;
            if (v) this.press = null;
            this.arrange(true);
        });
        this.onCommand('setMaxWidth', (w) => this.configure({ maxWidth: w }));
    }

    // ---------------------------------------------------------------- cards in / out

    private makeCard(card: PictureCardData, faceUp: boolean): PictureCard {
        const { cardWidth, ratio, assets } = this.config;
        return this.make(PictureCard, { card, width: cardWidth, ratio, faceUp, assets, interactive: true });
    }

    private setCards(cards: PictureCardData[]): void {
        for (const c of this.cards.splice(0)) c.destroy({ children: true });
        for (const card of cards) {
            const view = this.makeCard(card, !card.hidden);
            this.strip.addChild(view);
            this.cards.push(view);
        }
        this.scroll = 0;
        this.arrange(false);
    }

    private add({ card, from, flip: turns }: IncomingPictureCard): void {
        const flip = turns && !card.hidden;
        const view = this.makeCard(card, !flip && !card.hidden);
        this.cards.push(view);
        this.scroll = this.maxScroll();
        if (from) {
            this.addChild(view);
            const local = this.toLocal(from);
            view.position.set(local.x, local.y);
            const slot = this.slot(this.cards.length - 1);
            void moveTo(view, this.strip, slot, { scale: this.fitScale(), duration: 300, flip: Boolean(flip), easing: ease.outQuad }).then(() => this.arrange(false));
        } else {
            this.strip.addChild(view);
            if (flip) void view.flip();
        }
        this.arrange(true, view);
    }

    /** Remove a card and tell the world where it was (it is destroyed here). */
    private playCard(card: PictureCard): void {
        const i = this.cards.indexOf(card);
        if (i === -1) return;
        this.cards.splice(i, 1);
        const out: OutgoingPictureCard = { card: card.card, from: card.getGlobalPosition() };
        stopMotion(card);
        card.destroy({ children: true });
        this.scroll = Math.min(this.scroll, this.maxScroll());
        this.arrange(true);
        this.notify('play', out);
    }

    // ---------------------------------------------------------------- layout

    private cardHeight(): number {
        return Math.round(this.config.cardWidth * this.config.ratio);
    }

    private rowHeight(): number {
        return this.cardHeight() + this.config.lift + OUTLINE_ROOM * 2;
    }

    private fitScale(): number {
        if (!this.uiLook.tableLayout) return 1;
        const { maxWidth, cardWidth, spread } = this.config;
        return Math.min(1, (maxWidth - OUTLINE_ROOM*2) / (cardWidth * (1 + Math.max(0,this.cards.length-1)*spread)));
    }

    private step(): number {
        return this.config.cardWidth * this.config.spread * this.fitScale();
    }

    private contentWidth(): number {
        const n = this.cards.length;
        return n ? this.config.cardWidth * this.fitScale() + (n - 1) * this.step() + OUTLINE_ROOM * 2 : 0;
    }

    private maxScroll(): number {
        return Math.max(0, this.contentWidth() - this.config.maxWidth);
    }

    /** Where card `i` sits inside the strip (center). */
    private slot(i: number): PointData {
        const offset = Math.max(0, (this.config.maxWidth - this.contentWidth()) / 2);
        const marked = this.isMarked(this.cards[i]);
        return {
            x: offset + OUTLINE_ROOM + this.config.cardWidth * this.fitScale() / 2 + i * this.step(),
            y: OUTLINE_ROOM + this.config.lift + this.cardHeight() / 2 - (marked ? this.config.lift : 0),
        };
    }

    private isPlayable(card: PictureCard): boolean {
        return !this.disabled && (!this.playable || this.playable.has(card.card.id));
    }

    /** Outlined and raised: playable while a set of playable ids is given. */
    private isMarked(card: PictureCard | undefined): boolean {
        return Boolean(card) && !this.disabled && this.playable !== null && this.playable.has(card!.card.id);
    }

    /** Move every card to its slot, refresh marks, scroll position and the bar. */
    private arrange(animate: boolean, skip?: PictureCard): void {
        this.scroll = Math.max(0, Math.min(this.scroll, this.maxScroll()));
        this.strip.x = -this.scroll;
        const outline = this.config.outline ?? this.context.theme.accent;
        this.cards.forEach((card, i) => {
            const marked = this.isMarked(card);
            this.tell(card, 'setOutline', marked ? outline : null);
            card.tint = this.disabled || !this.playable || marked || card.card.hidden ? NORMAL_TINT : DIM_TINT;
            card.zIndex = i;
            if (card === skip || card.parent !== this.strip) return;
            const s = this.slot(i);
            if (this.uiLook.tableLayout && animate) {
                void moveTo(card, this.strip, s, { scale: this.fitScale(), duration: 280, easing: ease.outQuad });
            } else if (animate) tween(card, { x: s.x, y: s.y }, 200, ease.outQuad);
            else {
                stopMotion(card);
                card.position.set(s.x, s.y);
                card.scale.set(this.fitScale());
            }
        });
        this.strip.sortableChildren = true;
        this.drawBar();
    }

    /** A thin bar under the row that shows which part of a long hand is visible. */
    private drawBar(): void {
        const { maxWidth } = this.config;
        const y = this.rowHeight() + BAR_GAP;
        this.bar.clear();
        const content = this.contentWidth();
        if (content <= maxWidth) return;
        const theme = this.context.theme;
        const thumb = Math.max(24, (maxWidth / content) * maxWidth);
        const at = (this.scroll / this.maxScroll()) * (maxWidth - thumb);
        this.bar.roundRect(0, y, maxWidth, BAR_HEIGHT, 2).fill({ color: theme.border, alpha: 0.35 });
        this.bar.roundRect(at, y, thumb, BAR_HEIGHT, 2).fill({ color: theme.accent, alpha: 0.9 });
    }

    protected render(): void {
        const h = this.layoutHeight;
        this.clip.clear().rect(0, 0, this.config.maxWidth, this.rowHeight()).fill(0xffffff);
        this.hitArea = new Rectangle(0, 0, this.config.maxWidth, h);
        for (const card of this.cards) card.configure({ width: this.config.cardWidth, ratio: this.config.ratio, assets: this.config.assets });
        this.arrange(false);
    }

    // ---------------------------------------------------------------- input: tap or scroll

    private cardUnder(e: FederatedPointerEvent): PictureCard | null {
        let target = e.target as Container | null;
        while (target && target !== this) {
            if (target instanceof PictureCard && this.cards.includes(target)) return target;
            target = target.parent;
        }
        return null;
    }

    private pressStart(e: FederatedPointerEvent): void {
        if (this.press) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        this.press = { pointerId: e.pointerId, x: e.global.x, scroll: this.scroll, card: this.cardUnder(e), moved: false };
    }

    private pressMove(e: FederatedPointerEvent): void {
        const p = this.press;
        if (!p || e.pointerId !== p.pointerId) return;
        const dx = (e.global.x - p.x) / Math.max(0.01, this.worldTransform.a);
        if (!p.moved && Math.abs(dx) < DRAG_START) return;
        p.moved = true;
        this.scroll = p.scroll - dx;
        this.arrange(false);
    }

    private pressEnd(e: FederatedPointerEvent): void {
        const p = this.press;
        if (!p || e.pointerId !== p.pointerId) return;
        this.press = null;
        if (p.moved || !p.card || p.card.destroyed || !this.isPlayable(p.card)) return;
        this.notify('tap', p.card.card);
    }

    private wheel(e: FederatedWheelEvent): void {
        if (!this.scrollable) return;
        this.scroll += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        this.arrange(false);
    }
}
