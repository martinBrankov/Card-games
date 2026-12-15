import type { PointData } from 'pixi.js';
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
    place: { slot: string; card: CardData; from?: PointData; flip?: boolean; rotation?: number; hidden?: number };
    /** Glow around one slot's card (null = none). */
    highlight: string | null;
    /** All cards fly to a point and vanish (the trick is taken). */
    collect: { to: PointData; pause?: number };
    clear: void;
    /** A face-down card flies from the center to a point and vanishes (dealing to a hidden hand). */
    dealTo: { to: PointData; from?: PointData; delay?: number };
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
    /** Exposed and hidden cards below the top card during consecutive wars. */
    private readonly columns = new Map<string, PlayingCard[]>();
    private generation = 0;
    private highlighted: string | null = null;

    constructor(settings?: Settings<TrickAreaConfig>, context?: ComponentContext) {
        super('TrickArea', DEFAULTS, settings, context);
        this.eventMode = 'none';
        this.onCommand('place', (play) => void this.place(play));
        this.onCommand('highlight', (slot) => this.highlight(slot));
        this.onCommand('collect', ({ to, pause }) => void this.collect(to, pause));
        this.onCommand('clear', () => this.clear());
        this.onCommand('dealTo', ({ to, delay, from }) => void this.dealTo(to, delay ?? 0, from));
        this.render();
    }

    get count(): number {
        return this.cards.size + [...this.columns.values()].reduce((n, pile) => n + pile.length, 0);
    }

    private async place({ slot, card, from, flip = false, rotation = 0, hidden }: TrickAreaCommands['place']): Promise<void> {
        const target = this.config.slots[slot] ?? { x: 0, y: 0 };
        const previous = this.cards.get(slot);
        const start = from ? this.toLocal(from) : target;
        const column = this.columns.get(slot) ?? [];
        if (hidden === undefined) previous?.destroy({ children: true });
        else {
            if (previous) column.push(previous);
            this.columns.set(slot, column);
            // Compress long wars into a fixed strip so no card reaches the captions.
            const step = Math.min(9, 36 / Math.max(1, column.length + hidden));
            for (let i = 0; i < hidden; i++) {
                const back = this.makeCard(card, false);
                back.position.set(start.x, start.y);
                this.addChild(back);
                column.push(back);
            }
            column.forEach((v, i) => {
                const y = target.y - 18 + i * step;
                void moveTo(v, this, { x: target.x, y }, { rotation: target.rotation, duration: PLACE_MS, delay: Math.max(0, i - column.length + hidden) * 55 });
            });
        }
        const view = this.makeCard(card, !flip);
        this.cards.set(slot, view);
        this.addChild(view);
        view.position.set(start.x, start.y);
        view.rotation = rotation;
        this.drawGlow();
        const y = column.length ? target.y - 18 + Math.min(36, column.length * 9) : target.y;
        await moveTo(view, this, { x: target.x, y }, { rotation: target.rotation ?? 0, flip, duration: PLACE_MS, delay: (hidden ?? 0) * 55 });
        if (!this.destroyed && this.cards.get(slot) === view) this.notify('placed', slot);
    }

    private highlight(slot: string | null): void {
        this.highlighted = slot;
        this.drawGlow();
    }

    private drawGlow(): void {
        for (const [slot, view] of this.cards) this.tell(view, 'setGlow', slot === this.highlighted ? this.config.glow : null);
    }

    private async collect(to: PointData, pause = 0): Promise<void> {
        const round = this.generation;
        // Release the slots immediately. A quick next turn must never enter this collection.
        const views = [...this.columns.values()].flat().concat([...this.cards.values()]);
        this.highlighted = null;
        this.cards.clear();
        this.columns.clear();
        if (pause) await wait(pause);
        if (this.destroyed || round !== this.generation) return;
        for (const view of views) this.tell(view, 'setGlow', null);
        const point = this.toLocal(to);
        const stagger = Math.min(40, 190 / Math.max(1, views.length - 1));
        await Promise.all(views.map(async (view, i) => {
            await moveTo(view, this, point, { duration: COLLECT_MS, scale: 0.55, delay: i * stagger });
            if (!view.destroyed) view.destroy({ children: true });
        }));
        if (!this.destroyed && round === this.generation) this.notify('collected', views.length);
    }

    private clear(): void {
        this.generation++;
        this.cards.clear();
        this.columns.clear();
        this.highlighted = null;
        for (const view of this.removeChildren()) view.destroy({ children: true });
    }

    private async dealTo(to: PointData, delay: number, from?: PointData): Promise<void> {
        const round = this.generation;
        if (delay) await wait(delay);
        if (this.destroyed || round !== this.generation) return;
        const view = this.makeCard({ rank: 'A', suit: 'S' }, false);
        this.addChild(view);
        if (from) view.position.copyFrom(this.toLocal(from));
        await moveTo(view, this, this.toLocal(to), { duration: DEAL_MS, scale: 0.6 });
        if (!view.destroyed) view.destroy({ children: true });
    }

    private makeCard(card: CardData, faceUp: boolean): PlayingCard {
        return this.make(PlayingCard, { card, faceUp, width: this.config.cardWidth, interactive: false, assets: this.config.assets });
    }

    protected render(): void {
        this.drawGlow();
    }
}
