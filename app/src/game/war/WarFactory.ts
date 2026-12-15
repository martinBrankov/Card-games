import { ActionBar, Backdrop, Banner, CardPile, TextPlate, TrickArea, deckCards } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { WarLogic } from './WarLogic';
import type { WarConfig } from './config';
import { WAR_DECK } from './rules';

/** All 52 cards: their faces come from the pack when it has them, else they are drawn. */
const DECK = deckCards(WAR_DECK);

/** Everything on the War table. */
export interface WarComponents {
    backdrop: Backdrop;
    /** „Георги · 25 карти в тестето“ and the same for the player. */
    georgiPlate: TextPlate;
    youPlate: TextPlate;
    georgiDeck: CardPile;
    youDeck: CardPile;
    /** The two open cards, side by side: Георги left, the player right. */
    table: TrickArea;
    georgiName: TextPlate;
    youName: TextPlate;
    banner: Banner;
    score: TextPlate;
    stake: TextPlate;
    hint: TextPlate;
    actions: ActionBar;
}

export const ACTION_IDS = ['FLIP', 'WAR', 'NEW_GAME'] as const;
export type ActionId = (typeof ACTION_IDS)[number];

export const TABLE_SLOTS = { georgi: { x: -58, y: 0, rotation: -0.03 }, you: { x: 58, y: 0, rotation: 0.03 } };

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('war');

/**
 * Creates and configures the War components and the logic, and names the asset roles they use.
 * Only existing components are used: with a pack of the gold skin the table, plates, buttons and banner take its pictures.
 */
export class WarFactory extends GameFactory<WarConfig, WarComponents, WarLogic> {
    protected readonly assetRoles = ['table', 'cardBack'];
    protected readonly optionalAssetRoles = [...GoldSkin.cardRoles, ...DECK.map(cardFaceRole), ...GoldSkin.roles, ...GoldSkin.wideRoles, BACKGROUND];

    private get gold(): GoldSkin | null {
        return this.hasSkin(GOLD, GoldSkin.roles) ? new GoldSkin((role) => this.asset(role)) : null;
    }

    createLogic(): WarLogic {
        return new WarLogic();
    }

    createComponents(): WarComponents {
        const gold = this.gold;
        const { names } = this.config;
        return {
            backdrop: this.createBackdrop(gold),
            georgiPlate: this.createPlate(250, 36, 0.5, gold),
            youPlate: this.createPlate(250, 36, 0.5, gold),
            georgiDeck: this.createDeck(),
            youDeck: this.createDeck(),
            table: this.create(TrickArea, { cardWidth: 72, slots: TABLE_SLOTS, assets: { slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'), faces: this.cardFaces(DECK) } }),
            georgiName: this.createPlate(120, 24, 0.62, null, names.georgi),
            youName: this.createPlate(120, 24, 0.62, null, names.you),
            banner: this.create(Banner, { width: 300, height: 76, ...gold?.banner() }),
            score: this.createPlate(300, 26, 0.55, null),
            stake: this.createPlate(300, 26, 0.55, null),
            hint: this.createPlate(320, 20, 0.7, null),
            actions: this.createActionBar(gold),
        };
    }

    private createBackdrop(gold: GoldSkin | null): Backdrop {
        const { title, subtitle } = this.config.texts;
        return this.create(Backdrop, {
            texts: { title, subtitle },
            textY: 0.3,
            ...(gold ? { textAlpha: 0.16, ...gold.backdrop({ wide: this.hasSkin(GOLD, GoldSkin.wideRoles), cover: this.optionalAsset(BACKGROUND) }) } : { assets: { background: { texture: this.asset('table') } } }),
        });
    }

    /** A face-down deck: it only needs cards to show a stack and the count. */
    private createDeck(): CardPile {
        return this.create(CardPile, { cards: [], faceUp: false, cardWidth: 46, showCount: true, assets: { slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack') } });
    }

    private createPlate(width: number, height: number, fontScale: number, gold: GoldSkin | null, text = ''): TextPlate {
        return this.create(TextPlate, { width, height, fontScale, texts: { text }, assets: { background: gold && height > 30 ? gold.plate() : null, icon: null } });
    }

    private createActionBar(gold: GoldSkin | null): ActionBar {
        const t = this.config.texts.actions;
        const main = gold ? { assets: gold.button('gold') } : {};
        const dark = gold ? { assets: gold.button('dark') } : {};
        return this.create(ActionBar, {
            maxWidth: 340,
            ...(gold ? { buttonHeight: 46, font: 'serif' as const } : {}),
            fontSize: 17,
            actions: [
                { id: 'FLIP', label: t.flip, ...main },
                { id: 'WAR', label: t.war, ...main },
                { id: 'NEW_GAME', label: t.newGame, icon: 'refresh', variant: 'danger', ...dark },
            ],
            visible: [],
        });
    }
}
