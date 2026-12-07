import { Container, Graphics, Rectangle, type PointData } from 'pixi.js';
import { Badge, Label, PictureCard, moveTo, stopMotion, type PictureCardAssets, type PictureCardData, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface PicturePileConfig {
    /** Face up = played cards (the last one on top), face down = a draw pile. */
    faceUp: boolean;
    cardWidth: number;
    ratio: number;
    texts: { label: string };
    /** Count badge; null = only on a face-down pile. */
    showCount: boolean | null;
    /** Colour of the outline on the top card („tap me“); null = none. */
    highlight: number | null;
    /** Round picture behind the count (asset alias; the number is then in the theme's text colour); null = an accent pill. */
    badgeImage: string | null;
    assets: Partial<PictureCardAssets>;
}

export interface PicturePileCommands {
    /** The cards of a face-up pile (last = top). */
    setCards: PictureCardData[];
    /** How many cards a face-down pile holds (their faces are not needed). */
    setCount: number;
    /** A card flies onto a face-up pile from a global point. */
    receive: { card: PictureCardData; from?: PointData; delay?: number };
    setHighlight: number | null;
}

export interface PicturePileOutput {
    tap: void;
    count: number;
}

const DEFAULTS: PicturePileConfig = { faceUp: true, cardWidth: 80, ratio: 1.4, texts: { label: '' }, showCount: null, highlight: null, badgeImage: null, assets: {} };
const LAYERS = 3;
const LAYER_OFFSET = 1.5;
const MAX_TILT = 0.16;

/**
 * A pile of picture cards (cards with any keys, e.g. „Руни“): the open pile of played cards,
 * slightly messy, or a face-down draw pile with a count. Origin = center of the top card.
 */
export class PicturePile extends Component<PicturePileConfig, PicturePileCommands, PicturePileOutput> {
    private cards: PictureCardData[] = [];
    private hidden = 0;
    /** Bumped when the cards are replaced: cards still flying from before must not land on the new pile. */
    private epoch = 0;
    private readonly empty = new Graphics();
    private readonly layers = new Container();
    private readonly flying = new Container();
    private readonly badge: Badge;
    private readonly caption: Label;

    constructor(settings?: Settings<PicturePileConfig>, context?: ComponentContext) {
        super('PicturePile', DEFAULTS, settings, context);
        const theme = this.context.theme;
        const image = this.config.badgeImage;
        this.badge = this.make(Badge, { value: 0, color: theme.accent, textColor: image ? theme.text : theme.onAccent, hideZero: false, image });
        this.caption = this.make(Label, { texts: { text: this.config.texts.label }, size: 13, color: this.context.theme.muted, anchorX: 0.5 });
        this.addChild(this.empty, this.layers, this.flying, this.badge, this.caption);
        this.eventMode = 'static';
        this.cursor = 'pointer';
        this.on('pointertap', () => this.notify('tap'));
        this.onCommand('setCards', (cards) => {
            this.cancelFlights();
            this.cards = [...cards];
            this.changed();
        });
        this.onCommand('setCount', (n) => {
            this.hidden = Math.max(0, Math.floor(n));
            this.changed();
        });
        this.onCommand('receive', (r) => void this.receive(r.card, r.from, r.delay));
        this.onCommand('setHighlight', (color) => this.configure({ highlight: color }));
        this.render();
    }

    get count(): number {
        return this.config.faceUp ? this.cards.length : this.hidden;
    }

    get cardHeight(): number {
        return Math.round(this.config.cardWidth * this.config.ratio);
    }

    get layoutWidth(): number {
        return this.config.cardWidth;
    }

    get layoutHeight(): number {
        return this.cardHeight + (this.config.texts.label ? 28 : 0);
    }

    private changed(): void {
        this.render();
        this.notify('count', this.count);
    }

    /** Drop the cards still on their way (e.g. a new round is dealt while the last card flies). */
    private cancelFlights(): void {
        this.epoch++;
        for (const flyer of this.flying.removeChildren()) {
            stopMotion(flyer);
            flyer.destroy({ children: true });
        }
    }

    /** A card lands on the pile; if the pile was replaced meanwhile (`setCards`), it is dropped. */
    private async receive(card: PictureCardData, from?: PointData, delay = 0): Promise<void> {
        const epoch = this.epoch;
        if (from) {
            const { cardWidth, ratio, assets } = this.config;
            const flyer = this.make(PictureCard, { card, width: cardWidth, ratio, faceUp: true, interactive: false, assets });
            const local = this.flying.toLocal(from);
            flyer.position.set(local.x, local.y);
            this.flying.addChild(flyer);
            await moveTo(flyer, this.flying, { x: 0, y: 0 }, { rotation: tiltOf(card.id), delay, duration: 280 });
            if (!flyer.destroyed) flyer.destroy({ children: true });
            if (this.destroyed || epoch !== this.epoch) return;
        }
        this.cards.push(card);
        this.changed();
    }

    // ---------------------------------------------------------------- drawing

    protected render(): void {
        const w = this.config.cardWidth;
        const h = this.cardHeight;
        const n = this.count;
        this.drawEmpty(w, h, n === 0);
        this.drawLayers(n);
        this.tell(this.badge, 'setValue', n);
        this.badge.visible = this.config.showCount ?? !this.config.faceUp;
        this.badge.position.set(w / 2 - 4, -h / 2 - 4);
        this.caption.y = h / 2 + 8;
        this.tell(this.caption, 'setText', this.config.texts.label);
        this.hitArea = new Rectangle(-w / 2, -h / 2, w, h);
    }

    private drawEmpty(w: number, h: number, visible: boolean): void {
        const theme = this.context.theme;
        this.empty.clear().roundRect(-w / 2, -h / 2, w, h, w * 0.09).stroke({ width: 2, color: theme.border, alpha: 0.7 });
        if (this.config.highlight !== null) this.empty.roundRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, w * 0.09 + 3).stroke({ width: 3, color: this.config.highlight });
        this.empty.visible = visible || this.config.highlight !== null;
    }

    /** A few cards on top are drawn; the rest is the count. */
    private drawLayers(n: number): void {
        for (const child of this.layers.removeChildren()) child.destroy({ children: true });
        const shown = Math.min(n, LAYERS);
        const { cardWidth, ratio, assets, faceUp } = this.config;
        for (let k = 0; k < shown; k++) {
            const top = k === shown - 1;
            const card = faceUp ? this.cards[n - shown + k] : { id: `back-${k}`, face: '' };
            const view = this.make(PictureCard, { card, width: cardWidth, ratio, faceUp, interactive: false, assets, outline: top ? this.config.highlight : null });
            const lift = (shown - 1 - k) * LAYER_OFFSET;
            view.position.set(lift, lift);
            view.rotation = faceUp && !top ? tiltOf(card.id) : faceUp ? tiltOf(card.id) * 0.4 : 0;
            this.layers.addChild(view);
        }
    }
}

/** A small, stable tilt per card id (the open pile looks a bit messy, the same way every time). */
function tiltOf(id: string): number {
    let hash = 0;
    for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
    return (((hash >>> 0) % 1000) / 1000 - 0.5) * MAX_TILT * 2;
}
