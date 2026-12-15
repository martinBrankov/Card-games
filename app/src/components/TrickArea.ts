import { Graphics, Sprite, type PointData } from 'pixi.js';
import { PlayingCard, moveTo, wait, type CardData, type PlayingCardAssets, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface TrickSlot {
    x: number;
    y: number;
    rotation?: number;
}

export interface TrickAreaConfig {
    cardWidth: number;
    /** Where each player's card lands, relative to the center (e.g. south / east / north / west). */
    slots: Record<string, TrickSlot>;
    assets: Partial<PlayingCardAssets>;
    /** Glow around the winning card. */
    glow: number;
}

export interface TrickAreaCommands {
    /** A card comes to its player's slot (from a point on screen, e.g. the hand or the portrait). */
    place: { slot: string; card: CardData; from?: PointData; flip?: boolean };
    /** Glow around one slot's card (null = none). */
    highlight: string | null;
    /** All cards fly to a point and vanish (the trick is taken). */
    collect: { to: PointData };
    clear: void;
    /** A face-down card flies from the center to a point and vanishes (dealing to a hidden hand). */
    dealTo: { to: PointData; delay?: number };
}

export interface TrickAreaOutput {
    placed: string;
    collected: number;
}

const COMPASS: Record<string, TrickSlot> = {
    south: { x: 0, y: 58, rotation: 0 },
    east: { x: 62, y: 0, rotation: 0.05 },
    north: { x: 0, y: -58, rotation: -0.03 },
    west: { x: -62, y: 0, rotation: -0.05 },
};

const DEFAULTS: TrickAreaConfig = { cardWidth: 64, slots: COMPASS, assets: {}, glow: 0xffd36a };

const PLACE_MS = 260;
const COLLECT_MS = 380;
const DEAL_MS = 280;

/** The cards of the current trick, one slot per player, around a center point. Origin = center. */
export class TrickArea extends Component<TrickAreaConfig, TrickAreaCommands, TrickAreaOutput> {
    private readonly cards = new Map<string, PlayingCard>();
    private readonly glowG = new Graphics();
    private highlighted: string | null = null;

    constructor(settings?: Settings<TrickAreaConfig>, context?: ComponentContext) {
        super('TrickArea', DEFAULTS, settings, context);
        const ref = this.config.assets.slot;
        const texture = ref ? this.context.assets.texture(ref) : null;
        if (texture) {
            for (const point of Object.values(this.config.slots)) {
                const slot = new Sprite(texture);
                slot.anchor.set(0.5);
                slot.position.set(point.x, point.y);
                slot.rotation = point.rotation ?? 0;
                slot.setSize(this.config.cardWidth, this.config.cardWidth * 1.4);
                slot.alpha = 0.24;
                this.addChild(slot);
            }
        }
        this.addChild(this.glowG);
        this.eventMode = 'none';
        this.onCommand('place', ({ slot, card, from, flip }) => void this.place(slot, card, from, flip ?? false));
        this.onCommand('highlight', (slot) => this.highlight(slot));
        this.onCommand('collect', ({ to }) => void this.collect(to));
        this.onCommand('clear', () => this.clear());
        this.onCommand('dealTo', ({ to, delay }) => void this.dealTo(to, delay ?? 0));
        this.render();
    }

    get count(): number {
        return this.cards.size;
    }

    private async place(slot: string, card: CardData, from: PointData | undefined, flip: boolean): Promise<void> {
        const target = this.config.slots[slot] ?? { x: 0, y: 0 };
        this.cards.get(slot)?.destroy();
        const view = this.makeCard(card, !flip);
        this.cards.set(slot, view);
        this.addChild(view);
        const start = from ? this.toLocal(from) : target;
        view.position.set(start.x, start.y);
        await moveTo(view, this, target, { rotation: target.rotation ?? 0, flip, duration: PLACE_MS });
        this.notify('placed', slot);
    }

    private highlight(slot: string | null): void {
        this.highlighted = slot;
        this.drawGlow();
    }

    private drawGlow(): void {
        this.glowG.clear();
        const view = this.highlighted ? this.cards.get(this.highlighted) : undefined;
        if (!view) return;
        const w = this.config.cardWidth + 8;
        const h = this.config.cardWidth * PlayingCard.RATIO + 8;
        const target = this.config.slots[this.highlighted!] ?? { x: 0, y: 0 };
        this.glowG
            .roundRect(target.x - w / 2 - 4, target.y - h / 2 - 4, w + 8, h + 8, 12)
            .fill({ color: this.config.glow, alpha: 0.25 })
            .roundRect(target.x - w / 2, target.y - h / 2, w, h, 9)
            .stroke({ width: 3, color: this.config.glow });
        this.glowG.rotation = 0;
    }

    private async collect(to: PointData): Promise<void> {
        const views = [...this.cards.values()];
        this.cards.clear();
        this.highlight(null);
        const point = this.toLocal(to);
        await Promise.all(
            views.map(async (view, i) => {
                await moveTo(view, this, point, { duration: COLLECT_MS, scale: 0.45, delay: i * 40 });
                view.destroy();
            }),
        );
        this.notify('collected', views.length);
    }

    private clear(): void {
        for (const view of this.cards.values()) view.destroy();
        this.cards.clear();
        this.highlight(null);
    }

    private async dealTo(to: PointData, delay: number): Promise<void> {
        if (delay) await wait(delay);
        if (this.destroyed) return;
        const view = this.makeCard({ rank: 'A', suit: 'S' }, false);
        this.addChild(view);
        await moveTo(view, this, this.toLocal(to), { duration: DEAL_MS, scale: 0.6 });
        view.destroy();
    }

    private makeCard(card: CardData, faceUp: boolean): PlayingCard {
        return this.make(PlayingCard, { card, faceUp, width: this.config.cardWidth, interactive: false, assets: this.config.assets });
    }

    protected render(): void {
        this.drawGlow();
    }
}
