import { Container, Graphics, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
import { PlayingCard, type CardData, type PlayingCardAssets, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** One group of cards laid on the table (a meld): fanned, with a mark when it is finished (a canasta). */
export interface MeldView {
    id: string;
    cards: CardData[];
    /** A finished meld: shown squared with a gold (`natural`) or red (`mixed`) ring and its label. */
    closed?: 'natural' | 'mixed' | null;
    /** A short text under it (its points, „500“). */
    label?: string;
}

export interface MeldRowConfig {
    width: number;
    cardWidth: number;
    /** The step between the fanned cards of a meld, px. */
    step: number;
    /** At most this many rows (the melds get a smaller step when they do not fit). */
    rows: number;
    assets: Partial<PlayingCardAssets> & { natural?: number; mixed?: number; glow?: number; label?: number };
}

export interface MeldRowCommands {
    setMelds: MeldView[];
    /** These melds glow (they can take the chosen cards). */
    setHighlight: string[];
}

export interface MeldRowOutput {
    /** A meld was tapped. */
    tap: string;
}

const DEFAULTS: MeldRowConfig = { width: 380, cardWidth: 34, step: 10, rows: 2, assets: {} };
const GAP = 8;
const LABEL = 13;

/**
 * Rows of melds (the cards a player laid down, Канаста): each meld a small fan of cards, a finished one squared with a
 * coloured ring; they wrap into rows (squeezed when there are many). A tap on a meld gives its id. Origin = top-left.
 */
export class MeldRow extends Component<MeldRowConfig, MeldRowCommands, MeldRowOutput> {
    private melds: MeldView[] = [];
    private highlight = new Set<string>();
    private readonly layer = new Container();
    private readonly glow = new Graphics();
    /** Where each meld is, for taps. */
    private boxes: { id: string; x: number; y: number; w: number; h: number }[] = [];

    constructor(settings?: Settings<MeldRowConfig>, context?: ComponentContext) {
        super('MeldRow', DEFAULTS, settings, context);
        this.addChild(this.glow, this.layer);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => {
            const pt = this.toLocal(e.global);
            const box = this.boxes.find((b) => pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h);
            if (box) this.notify('tap', box.id);
        });
        this.onCommand('setMelds', (melds) => {
            this.melds = melds;
            this.render();
        });
        this.onCommand('setHighlight', (ids) => {
            this.highlight = new Set(ids);
            this.drawGlow();
        });
        this.render();
    }

    get cardHeight(): number {
        return Math.round(this.config.cardWidth * PlayingCard.RATIO);
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.rows * (this.cardHeight + LABEL) + (this.config.rows - 1) * 4;
    }

    protected render(): void {
        this.hitArea = new Rectangle(0, 0, this.config.width, this.layoutHeight);
        for (const child of this.layer.removeChildren()) child.destroy({ children: true });
        this.boxes = [];
        const { cardWidth: cw, width } = this.config;
        const ch = this.cardHeight;
        // the widest step that fits every meld into the rows
        const widthOf = (m: MeldView, step: number) => cw + (m.closed ? 0 : (m.cards.length - 1) * step);
        const rowsFor = (step: number) => {
            let rows = 1;
            let x = 0;
            for (const m of this.melds) {
                const w = widthOf(m, step);
                if (x > 0 && x + w > width) {
                    rows++;
                    x = 0;
                }
                x += w + GAP;
            }
            return rows;
        };
        let step = this.config.step;
        while (step > 3 && rowsFor(step) > this.config.rows) step -= 1;
        const a = this.config.assets;
        let x = 0;
        let y = 0;
        for (const meld of this.melds) {
            const w = widthOf(meld, step);
            if (x > 0 && x + w > width) {
                x = 0;
                y += ch + LABEL + 4;
            }
            const group = new Container();
            group.position.set(x, y);
            const cards = meld.closed ? meld.cards.slice(-1) : meld.cards;
            cards.forEach((card, i) => {
                const view = this.make(PlayingCard, { card, faceUp: true, width: cw, interactive: false, assets: a });
                view.eventMode = 'none';
                view.position.set(cw / 2 + i * step, ch / 2);
                group.addChild(view);
            });
            if (meld.closed) {
                const ring = new Graphics()
                    .roundRect(-2, -2, cw + 4, ch + 4, cw * 0.14)
                    .stroke({ width: 2.5, color: meld.closed === 'natural' ? (a.natural ?? 0xe8c25a) : (a.mixed ?? 0xd0453a) });
                group.addChild(ring);
            }
            const text = meld.label ?? (meld.closed ? '' : `×${meld.cards.length}`);
            if (text) {
                const label = new Text({ text, style: { fontFamily: 'Georgia, serif', fontWeight: '700', fontSize: 11, fill: a.label ?? 0xf3e6c4 } });
                label.anchor.set(0.5, 0);
                label.position.set(w / 2, ch + 1);
                group.addChild(label);
            }
            this.layer.addChild(group);
            this.boxes.push({ id: meld.id, x, y, w, h: ch + LABEL });
            x += w + GAP;
        }
        this.drawGlow();
    }

    private drawGlow(): void {
        this.glow.clear();
        const color = this.config.assets.glow ?? 0xffd36a;
        for (const b of this.boxes) {
            if (!this.highlight.has(b.id)) continue;
            this.glow.roundRect(b.x - 4, b.y - 4, b.w + 8, this.cardHeight + 8, 8).fill({ color, alpha: 0.18 }).stroke({ width: 2.5, color, alpha: 0.95 });
        }
    }
}
