import { fadeHint, shadeHint } from './base/hint';
import { Container, Graphics, type PointData } from 'pixi.js';
import { Label, Panel, PlayingCard, gather, moveTo, type CardData, type PlayingCardAssets, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { overlappingSlots } from './base/trickLayout';

export interface CardTableConfig {
    width: number;
    height: number;
    cardWidth: number;
    /** Scale of the cards on the table. */
    cardScale: number;
    seamless?: boolean;
    texts: { hint: string };
    assets: { felt: number; border: number; cards: Partial<PlayingCardAssets> };
}

export interface CardTableCommands {
    /** A card lands on the table, flying in from a global point. */
    place: { card: CardData; from?: PointData; rotation?: number };
    /** Gather the cards in the middle and hand them out (`collected`). */
    collect: void;
    clear: void;
    setSize: { width: number; height: number };
}

export interface CardTableOutput {
    /** The trick was collected; each card with its current global position. */
    collected: { card: CardData; from: PointData }[];
    count: number;
}

const DEFAULTS: CardTableConfig = {
    width: 300,
    height: 200,
    cardWidth: 84,
    cardScale: 0.85,
    texts: { hint: '' },
    assets: { felt: 0x1b5e3a, border: 0x2e7d4f, cards: {} },
};

/** The middle of the table where played cards land (a trick). Origin = center. */
export class CardTable extends Component<CardTableConfig, CardTableCommands, CardTableOutput> {
    private readonly felt: Panel;
    private readonly help = new Container();
    private readonly hint: Label;
    private readonly cards = new Container();
    private round = 0;
    private readonly played: PlayingCard[] = [];

    constructor(settings?: Settings<CardTableConfig>, context?: ComponentContext) {
        super('CardTable', DEFAULTS, settings, context);
        this.felt = this.make(Panel, {});
        this.hint = this.make(Label, { texts: { text: this.config.texts.hint }, size: 13, color: this.context.theme.muted, anchorX: 0.5, anchorY: 0.5 });
        if (this.config.texts.hint) {
            shadeHint(this.help.addChild(new Graphics()), 0, 0, this.hint.width, this.hint.height);
            this.help.addChild(this.hint);
            fadeHint(this.help);
        }
        this.addChild(this.felt, this.help, this.cards);

        this.onCommand('place', (p) => this.place(p.card, p.from, p.rotation));
        this.onCommand('collect', () => void this.collect());
        this.onCommand('clear', () => this.clear());
        this.onCommand('setSize', (s) => this.configure(s));
        this.render();
    }

    get count(): number {
        return this.played.length;
    }

    private place(card: CardData, from?: PointData, rotation = 0): void {
        const view = this.make(PlayingCard, { card, width: this.config.cardWidth, interactive: false, assets: this.config.assets.cards });
        if (from) {
            const local = this.cards.toLocal(from);
            view.position.set(local.x, local.y);
            view.rotation = rotation;
            view.scale.set(1.08);
        }
        this.cards.addChild(view);
        this.played.push(view);
        this.help.visible = false;
        const i = this.played.length - 1;
        if (this.config.seamless) {
            // Two cards overlapping like Belot's trick: the first up-left, the second down-right over it.
            const slot = overlappingSlots(this.config.cardWidth, ['north', 'south'])[i === 0 ? 'north' : 'south'];
            void moveTo(view, this.cards, { x: slot.x, y: slot.y }, { rotation: slot.rotation, scale: this.config.cardScale, duration: 300 });
            this.notify('count', this.played.length);
            return;
        }
        const spread = Math.min(4, this.played.length);
        const target = { x: ((i % 4) - (spread - 1) / 2) * 26, y: (Math.random() - 0.5) * 10 };
        void moveTo(view, this.cards, target, { rotation: (Math.random() - 0.5) * 0.4, scale: this.config.cardScale, duration: 300 });
        this.notify('count', this.played.length);
    }

    private async collect(): Promise<void> {
        if (!this.played.length) return;
        const round = this.round;
        const cards = this.played.splice(0);
        await gather(cards, this.cards, { x: 0, y: 0 }, { duration: 200, stagger: 40, rotation: 0 });
        if (this.destroyed || round !== this.round) return;
        const out = cards.map((c) => ({ card: c.card, from: c.getGlobalPosition() }));
        cards.forEach((c) => c.destroy({ children: true }));
        this.help.visible = true;
        this.notify('collected', out);
        this.notify('count', 0);
    }

    private clear(): void {
        this.round++;
        this.played.length = 0;
        for (const c of this.cards.removeChildren()) c.destroy({ children: true });
        this.help.visible = true;
        this.notify('count', 0);
    }

    protected render(): void {
        const { width, height, assets } = this.config;
        this.felt.visible = !this.config.seamless;
        this.tell(this.felt, 'setSize', { width, height });
        this.felt.configure({ background: { fill: assets.felt, fillAlpha: 0.35, border: assets.border, borderWidth: 1.5, radius: 16 } });
        this.felt.position.set(-width / 2, -height / 2);
    }
}
