import { glassIcon } from '../elements/base/glassIcon';

import { glassFace } from '../elements/base/glass';
import { Container, Graphics, Rectangle, Sprite } from 'pixi.js';
import { Label, Panel, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** One thing the player can do with a tower (a card of the menu). */
export interface TowerMenuAction {
    id: string;
    label: string;
    /** What it costs, or (with `gain`) what it brings back; null = no number. */
    price: number | null;
    /** The number is money back (green, with „+“). */
    gain?: boolean;
    /** It can be chosen now; a disabled card is dimmed and does nothing. */
    enabled: boolean;
    /** Enough supplies: otherwise the price is red (a tap is still reported, so the game can say why). */
    affordable: boolean;
    /** A word instead of the price while it is not available (e.g. „на път“, „цяла“). */
    note?: string | null;
    benefit?: string;
}

/** What the menu shows about one tower. */
export interface TowerMenuView {
    title: string;
    /** Soldiers now / at most; null = no garrison line. */
    soldiers: { now: number; max: number } | null;
    /** Building left / whole; null = no building line. */
    building: { now: number; max: number } | null;
    /** A line in place of the numbers (e.g. the enemy holds the tower). */
    status: string | null;
    actions: TowerMenuAction[];
}

export interface TowerMenuConfig {
    width: number;
    cardHeight: number;
    gap: number;
    padding: number;
    /** Colour of the texts (null = from the theme). */
    textColor: number | null;
    coinColor: number;
    texts: { soldiers: string; building: string };
    assets: {
        panel: SkinAsset;
        card: SkinAsset;
        /** Action id → icon (asset alias); an action without one shows its label only. */
        icons: Record<string, string>;
    };
}

export interface TowerMenuCommands {
    /** Show the menu with this content (the same content again changes nothing). */
    show: TowerMenuView;
    hide: void;
}

export interface TowerMenuOutput {
    /** An enabled card was tapped (its id). */
    pick: string;
    /** The ✕ was tapped. */
    close: void;
}

const DEFAULTS: TowerMenuConfig = {
    width: 246,
    cardHeight: 64,
    gap: 6,
    padding: 8,
    textColor: null,
    coinColor: 0xe9b949,
    texts: { soldiers: 'Войници', building: 'Здравина' },
    assets: {
        panel: { fill: 0x3a2b1f, fillAlpha: 0.96, border: 0xc9a24b, borderWidth: 2, radius: 12 },
        card: { fill: 0x2a1f17, fillAlpha: 0.95, border: 0x8a6a3a, borderWidth: 1.5, radius: 9 },
        icons: {},
    },
};

const HEADER = 24;
const STATUS = 20;
const CLOSE = 30;
const PRESSED_SCALE = 0.94;
const GAIN_COLOR = 0x7fd28a;

interface Card {
    id: string;
    box: Container;
    panel: Panel;
    icon: Sprite;
    benefit: Label;
    label: Label;
    coin: Graphics;
    price: Label;
}

/**
 * The menu of one tower in a tower-defense game: its name and level, its soldiers and building, and a card for
 * each order (send soldiers, repair, the next level, pull it down) with an icon, a name and the price – or a word
 * when it can not be done now. Cards that can not be done are dimmed; a price the supplies do not cover is red.
 * A tap on a card reports it, ✕ reports `close`; the game decides what they mean. The panel keeps taps from
 * falling through to the map. Origin = top-left.
 */
export class TowerMenu extends Component<TowerMenuConfig, TowerMenuCommands, TowerMenuOutput> {
    private readonly panel: Panel;
    private readonly title: Label;
    private readonly soldiers: Label;
    private readonly building: Label;
    private readonly status: Label;
    private readonly close = new Container({ label: 'close' });
    private readonly closePane = new Graphics();
    private readonly closeMark = new Graphics();
    private readonly cardRow = new Container({ label: 'cards' });
    private cards: Card[] = [];
    private view: TowerMenuView | null = null;
    private shown = '';

    constructor(settings?: Settings<TowerMenuConfig>, context?: ComponentContext) {
        super('TowerMenu', DEFAULTS, settings, context);
        this.panel = this.make(Panel, { dialog: 'smoke', background: this.config.assets.panel, width: this.config.width, height: this.layoutHeight, blocksInput: true });
        this.title = this.make(Label, { texts: { text: '' }, size: 15, weight: '800', font: 'serif', anchorX: 0, anchorY: 0.5 });
        this.soldiers = this.make(Label, { texts: { text: '' }, size: 11, weight: '700', font: 'serif', anchorX: 0, anchorY: 0.5 });
        this.building = this.make(Label, { texts: { text: '' }, size: 11, weight: '700', font: 'serif', anchorX: 0, anchorY: 0.5 });
        this.status = this.make(Label, { texts: { text: '' }, size: 11, weight: '700', font: 'serif', anchorX: 0, anchorY: 0.5 });
        this.close.addChild(this.closePane, this.closeMark);
        this.close.eventMode = 'static';
        this.close.cursor = 'pointer';
        this.close.hitArea = new Rectangle(0, 0, CLOSE, CLOSE);
        this.close.on('pointertap', () => this.notify('close'));
        this.addChild(this.panel, this.title, this.soldiers, this.building, this.status, this.close, this.cardRow);
        this.visible = false;
        this.onCommand('show', (view) => this.show(view));
        this.onCommand('hide', () => {
            this.visible = false;
            this.view = null;
            this.shown = '';
        });
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        const { padding, cardHeight } = this.config;
        return padding + HEADER + STATUS + cardHeight + padding;
    }

    private show(view: TowerMenuView): void {
        const shown = JSON.stringify(view);
        this.visible = true;
        if (shown === this.shown) return;
        this.shown = shown;
        const ids = view.actions.map((a) => a.id).join();
        if (ids !== this.cards.map((c) => c.id).join()) this.makeCards(view.actions);
        this.view = view;
        this.render();
    }

    private makeCards(actions: TowerMenuAction[]): void {
        this.cardRow.removeChildren().forEach((c) => c.destroy({ children: true }));
        this.cards = actions.map((action) => {
            const box = new Container({ label: `order:${action.id}` });
            const panel = this.make(Panel, { control: true, background: this.config.assets.card, width: 10, height: 10 });
            const icon = new Sprite();
            icon.anchor.set(0.5, 0);
            const label = this.make(Label, { texts: { text: action.label }, size: 10, weight: '700', font: 'serif', anchorX: 0.5, anchorY: 0.5 });
            const coin = new Graphics();
            const price = this.make(Label, { texts: { text: '' }, size: 12, weight: '800', font: 'serif', anchorX: 0, anchorY: 0.5 });
            const benefit = this.make(Label, { texts: { text: '' }, size: 9, weight: '700', anchorX: 0.5, anchorY: 0.5 });
            box.addChild(panel, icon, label, benefit, coin, price);
            box.eventMode = 'static';
            box.cursor = 'pointer';
            box.on('pointerdown', () => box.scale.set(PRESSED_SCALE));
            box.on('pointerup', () => box.scale.set(1));
            box.on('pointerupoutside', () => box.scale.set(1));
            box.on('pointertap', () => {
                const current = this.view?.actions.find((a) => a.id === action.id);
                if (current?.enabled) this.notify('pick', action.id);
            });
            this.cardRow.addChild(box);
            return { id: action.id, box, panel, icon, label, benefit, coin, price };
        });
    }

    protected render(): void {
        const view = this.view;
        if (!view) return;
        const { width: w, padding: p, gap, cardHeight: h, coinColor, texts, assets } = this.config;
        const theme = this.context.theme;
        const text = this.config.textColor ?? theme.text;
        this.tell(this.panel, 'setSize', { width: w, height: this.layoutHeight });

        this.tell(this.title, 'setText', view.title);
        this.tell(this.title, 'setColor', text);
        this.title.position.set(p + 2, p + HEADER / 2);

        // ✕ in the top-right corner
        this.close.position.set(w - CLOSE - 2, 2);
        const c = this.closeMark.clear();
        if (this.uiLook.glass) glassIcon(c, glassFace(this.closePane.clear(), this.frost, 2, 2, CLOSE - 4, CLOSE - 4));
        else c.circle(CLOSE / 2, CLOSE / 2, 11).fill({ color: 0x1b140e, alpha: 0.6 }).stroke({ width: 1.5, color: theme.border });
        c.moveTo(CLOSE / 2 - 5, CLOSE / 2 - 5).lineTo(CLOSE / 2 + 5, CLOSE / 2 + 5).moveTo(CLOSE / 2 + 5, CLOSE / 2 - 5).lineTo(CLOSE / 2 - 5, CLOSE / 2 + 5).stroke({ width: 2.5, color: this.uiLook.glass ? this.frost.ink : text, cap: 'round' });

        // the state: soldiers and building, or one line instead
        const y = p + HEADER + STATUS / 2;
        const lineColor = this.config.textColor === null ? theme.muted : text;
        this.status.visible = Boolean(view.status);
        this.soldiers.visible = !view.status && view.soldiers !== null;
        this.building.visible = !view.status && view.building !== null;
        if (view.status) {
            this.tell(this.status, 'setText', view.status);
            this.tell(this.status, 'setColor', 0xff9a80);
            this.status.position.set(p + 2, y);
        }
        if (view.soldiers) {
            this.tell(this.soldiers, 'setText', `${texts.soldiers} ${view.soldiers.now}/${view.soldiers.max}`);
            this.tell(this.soldiers, 'setColor', view.soldiers.now <= 1 ? 0xff9a80 : lineColor);
            this.soldiers.position.set(p + 2, y);
        }
        if (view.building) {
            this.tell(this.building, 'setText', `${texts.building} ${view.building.now}/${view.building.max}`);
            this.tell(this.building, 'setColor', view.building.now < view.building.max / 3 ? 0xff9a80 : lineColor);
            this.building.position.set(view.soldiers ? w / 2 : p + 2, y);
        }

        // the cards
        const n = this.cards.length;
        const cw = n ? (w - 2 * p - (n - 1) * gap) / n : 0;
        const top = p + HEADER + STATUS;
        this.cards.forEach((card, i) => {
            const action = view.actions.find((a) => a.id === card.id)!;
            card.box.pivot.set(cw / 2, h / 2);
            card.box.position.set(p + i * (cw + gap) + cw / 2, top + h / 2);
            card.box.hitArea = new Rectangle(0, 0, cw, h);
            card.box.eventMode = action.enabled ? 'static' : 'none';
            card.box.alpha = action.enabled ? 1 : 0.42;
            this.tell(card.panel, 'setSize', { width: cw, height: h });

            const alias = assets.icons[card.id];
            const texture = alias ? this.context.assets.texture(alias) : null;
            card.icon.visible = Boolean(texture);
            if (texture) {
                card.icon.texture = texture;
                const scale = Math.min((cw - 14) / texture.width, (h - (action.benefit ? 46 : 34)) / texture.height);
                card.icon.scale.set(scale);
                card.icon.position.set(cw / 2, 4);
            }
            this.tell(card.label, 'setText', action.label);
            if (this.uiLook.glass) card.label.alpha = card.price.alpha = this.frost.preset.textAlpha / 100;
            this.tell(card.label, 'setColor', this.uiLook.glass ? this.frost.ink : text);
            card.label.scale.set(1);
            card.label.scale.set(Math.min(1, (cw - 4) / Math.max(1, card.label.width)));
            card.label.position.set(cw / 2, h - (action.benefit ? 34 : 22));
            card.benefit.visible = Boolean(action.benefit);
            if (action.benefit) {
                this.tell(card.benefit, 'setText', action.benefit);
                this.tell(card.benefit, 'setColor', this.uiLook.glass ? 0x164425 : GAIN_COLOR);
                card.benefit.position.set(cw / 2, h - 22);
                card.benefit.scale.set(1);
                card.benefit.scale.set(Math.min(1, (cw - 4) / Math.max(1, card.benefit.width)));
            }

            // the price with a coin before it; „+“ and green for money back; a word when not available
            const g = card.coin.clear();
            const word = action.note ?? null;
            if (word || action.price === null) {
                this.tell(card.price, 'setText', word ?? '');
                this.tell(card.price, 'setColor', this.uiLook.glass ? this.frost.ink : theme.muted);
                this.tell(card.price, 'setSize', 10);
                // a long word shrinks to the card
                card.price.scale.set(1);
                card.price.scale.set(Math.min(1, (cw - 8) / Math.max(1, card.price.width)));
                card.price.position.set((cw - card.price.width) / 2, h - 9);
                return;
            }
            const gain = Boolean(action.gain);
            this.tell(card.price, 'setText', `${gain ? '+' : ''}${action.price}`);
            this.tell(card.price, 'setColor', this.uiLook.glass ? (gain || action.affordable ? this.frost.ink : 0x82091c) : gain ? GAIN_COLOR : action.affordable ? text : theme.danger);
            this.tell(card.price, 'setSize', 12);
            card.price.scale.set(1);
            const r = 5;
            const total = r * 2 + 4 + card.price.width;
            const left = (cw - total) / 2;
            g.circle(left + r, h - 9, r).fill(coinColor).stroke({ width: 1.2, color: 0x7a5418 });
            card.price.position.set(left + r * 2 + 4, h - 9);
        });
    }
}
