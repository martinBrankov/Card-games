import { preset } from '../../../shared/glassSettings';
import { glass as frosted } from '../../../shared/gameSkin';
import { ink } from '../elements/base/glass';
import { Container, Graphics, Rectangle, Sprite, Text } from 'pixi.js';
import { Label, Panel, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** One thing to build: its picture, name and price. */
export interface DefenseShopItem {
    id: string;
    name: string;
    price: number;
    /** Asset alias; null = no picture (the name and the price only). */
    picture: string | null;
}

export interface DefenseShopConfig {
    items: DefenseShopItem[];
    cardWidth: number;
    cardHeight: number;
    gap: number;
    /** Colours of the texts and of the coin before the price (null = from the theme). */
    textColor: number | null;
    coinColor: number;
    assets: {
        /** The card (drawn or a picture). */
        card: SkinAsset;
    };
}

export interface DefenseShopCommands {
    /** The chosen card (framed and ticked); null = none. */
    setChosen: string | null;
    /** The cards you can pay for now; the others are dimmed and their price is red. */
    setAffordable: string[];
    /** Whether the cards can be tapped at all (not in a pause or after the end). */
    setEnabled: boolean;
}

export interface DefenseShopOutput {
    /** A card was tapped (its id). */
    pick: string;
}

const DEFAULTS: DefenseShopConfig = {
    items: [],
    cardWidth: 108,
    cardHeight: 82,
    gap: 8,
    textColor: null,
    coinColor: 0xe9b949,
    assets: { card: { fill: 0x3a2b1f, fillAlpha: 0.95, border: 0x8a6a3a, borderWidth: 2, radius: 12 } },
};

const PRESSED_SCALE = 0.95;
const NAME_SIZE = 11;
const PRICE_SIZE = 17;

interface Card {
    item: DefenseShopItem;
    box: Container;
    panel: Panel;
    picture: Sprite;
    name: Label;
    coin: Graphics;
    price: Label;
    frame: Graphics;
    tick: Text;
}

/**
 * The build menu of a tower-defense game: one card per thing to build with its picture, name and price
 * (a coin before it). The chosen card has a thick gold frame and a ✓; cards you can not pay for are dimmed and
 * their price turns red. A tap reports the card; the game decides what it means. Origin = top-left.
 */
export class DefenseShop extends Component<DefenseShopConfig, DefenseShopCommands, DefenseShopOutput> {
    private readonly cards: Card[] = [];
    private chosen: string | null = null;
    private affordable: Set<string> | null = null;
    private enabled = true;

    constructor(settings?: Settings<DefenseShopConfig>, context?: ComponentContext) {
        super('DefenseShop', DEFAULTS, settings, context);
        for (const item of this.config.items) this.cards.push(this.makeCard(item));
        this.onCommand('setChosen', (id) => {
            this.chosen = id;
            this.render();
        });
        this.onCommand('setAffordable', (ids) => {
            this.affordable = new Set(ids);
            this.render();
        });
        this.onCommand('setEnabled', (enabled) => {
            this.enabled = enabled;
            this.render();
        });
        this.render();
    }

    get layoutWidth(): number {
        const n = this.config.items.length;
        return n * this.config.cardWidth + Math.max(0, n - 1) * this.config.gap;
    }

    get layoutHeight(): number {
        return this.config.cardHeight;
    }

    private makeCard(item: DefenseShopItem): Card {
        const box = new Container({ label: `card:${item.id}` });
        const panel = this.make(Panel, { control: true, background: this.config.assets.card, width: this.config.cardWidth, height: this.config.cardHeight });
        const picture = new Sprite();
        picture.anchor.set(0.5, 1);
        const name = this.make(Label, { texts: { text: item.name }, size: NAME_SIZE, weight: '700', font: 'serif', anchorX: 0.5, anchorY: 0.5 });
        const coin = new Graphics();
        const price = this.make(Label, { texts: { text: String(item.price) }, size: PRICE_SIZE, weight: '800', font: 'serif', anchorX: 0, anchorY: 0.5 });
        const frame = new Graphics();
        const tick = new Text({ text: '✓' });
        tick.anchor.set(0.5);
        box.addChild(panel, picture, name, coin, price, frame, tick);
        box.eventMode = 'static';
        box.cursor = 'pointer';
        box.on('pointerdown', () => box.scale.set(PRESSED_SCALE));
        box.on('pointerup', () => box.scale.set(1));
        box.on('pointerupoutside', () => box.scale.set(1));
        box.on('pointertap', () => this.enabled && this.notify('pick', item.id));
        this.addChild(box);
        return { item, box, panel, picture, name, coin, price, frame, tick };
    }

    protected render(): void {
        const { cardWidth: w, cardHeight: h, gap, textColor, coinColor, assets } = this.config;
        const theme = this.context.theme;
        const text = textColor ?? theme.text;
        this.cards.forEach((card, i) => {
            const chosen = card.item.id === this.chosen;
            const canPay = !this.affordable || this.affordable.has(card.item.id);
            // the pivot in the middle, so a press shrinks the card around its centre
            card.box.pivot.set(w / 2, h / 2);
            card.box.position.set(i * (w + gap) + w / 2, h / 2);
            card.box.hitArea = new Rectangle(0, 0, w, h);
            card.box.eventMode = this.enabled ? 'static' : 'none';
            card.box.alpha = !this.enabled ? 0.5 : canPay ? 1 : 0.62;
            this.tell(card.panel, 'setBackground', assets.card);
            this.tell(card.panel, 'setSize', { width: w, height: h });

            const texture = card.item.picture ? this.context.assets.texture(card.item.picture) : null;
            card.picture.visible = Boolean(texture);
            const pictureBottom = h - 34;
            if (texture) {
                card.picture.texture = texture;
                const k = Math.min((w - 16) / texture.width, (pictureBottom - 4) / texture.height);
                card.picture.scale.set(k);
                card.picture.position.set(w / 2, pictureBottom);
            }
            if (frosted) card.name.alpha = card.price.alpha = preset.textAlpha / 100;
            this.tell(card.name, 'setColor', frosted ? ink : text);
            card.name.position.set(w / 2, h - 26);

            const priceColor = frosted ? (canPay ? ink : 0x82091c) : canPay ? text : theme.danger;
            this.tell(card.price, 'setColor', priceColor);
            const coinR = 7;
            const total = coinR * 2 + 5 + card.price.width;
            const left = (w - total) / 2;
            card.coin.clear().circle(left + coinR, h - 11, coinR).fill(coinColor).stroke({ width: 1.5, color: 0x7a5418 });
            card.coin.circle(left + coinR, h - 11, coinR * 0.55).stroke({ width: 1, color: 0x7a5418, alpha: 0.7 });
            card.price.position.set(left + coinR * 2 + 5, h - 11);

            card.frame.clear();
            card.tick.visible = chosen;
            if (chosen) {
                card.frame.roundRect(-3, -3, w + 6, h + 6, 15).stroke({ width: 4, color: theme.accent });
                card.frame.circle(w - 10, 10, 11).fill(theme.accent).stroke({ width: 2, color: 0x2b1a0a });
                card.tick.style = { fontFamily: theme.font, fontSize: 15, fontWeight: '800', fill: theme.onAccent };
                card.tick.position.set(w - 10, 10);
            }
        });
    }
}
