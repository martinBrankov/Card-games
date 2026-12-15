import { ActionBar, Backdrop, Banner, CardPile, Hand, Modal, Portrait, TextPlate, deckCards, type PlayingCardAssets } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { RummyLogic } from './RummyLogic';
import type { RummyConfig } from './config';

/** Everything on the „Руми“ table. */
export interface RummyComponents {
    backdrop: Backdrop;
    menu: ActionBar;
    /** „Ръка 2 · Ти 34 · Георги 12“ */
    header: TextPlate;
    georgi: Portrait;
    /** Георги's cards: backs until the hand is shown. */
    georgiHand: Hand;
    stock: CardPile;
    discard: CardPile;
    hint: TextPlate;
    hand: Hand;
    you: Portrait;
    actions: ActionBar;
    banner: Banner;
}

const DECK = deckCards('full');
const BACKGROUND = GameFactory.backgroundRole('rummy');

/** Creates the „Руми“ components in the gold skin (the table, Георги, the stock and the discard pile, your hand) and the logic. */
export class RummyFactory extends GameFactory<RummyConfig, RummyComponents, RummyLogic> {
    protected readonly assetRoles = [...GoldSkin.roles, 'cardBack', 'menuButton'];
    protected readonly optionalAssetRoles = [...GoldSkin.cardRoles, ...DECK.map(cardFaceRole), ...GoldSkin.wideRoles, BACKGROUND];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): RummyLogic {
        return new RummyLogic();
    }

    createComponents(): RummyComponents {
        const gold = this.gold;
        const t = this.config.texts;
        const plate = (width: number, height: number, fontScale: number, color: number) => this.create(TextPlate, { width, height, fontScale, color, texts: { text: '' }, assets: { background: null, icon: null } });
        const portrait = (avatar: 'player' | 'left', name: string, size: number) =>
            this.create(Portrait, { size, image: gold.avatar(avatar), texts: { name }, labelWidth: 96, labelHeight: 24, bubbleSide: 'right', textColor: gold.cream, assets: gold.portrait() });
        return {
            backdrop: this.create(Backdrop, gold.backdrop({ wide: this.hasSkin(GOLD, GoldSkin.wideRoles), cover: this.optionalAsset(BACKGROUND) })),
            menu: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: gold.pictureButton('menuButton') }] }),
            header: plate(300, 24, 0.62, gold.cream),
            georgi: portrait('left', this.config.names.georgi, 52),
            georgiHand: this.create(Hand, { maxWidth: 300, cardWidth: 40, fan: 0, arc: 0, faceUp: false, selectMode: 'none', reorder: false, playDistance: 0, assets: this.cardAssets }),
            stock: this.create(CardPile, { faceUp: false, cardWidth: 70, texts: { label: t.stock }, showCount: true, assets: this.cardAssets }),
            discard: this.create(CardPile, { faceUp: true, cardWidth: 70, texts: { label: t.discard }, showCount: false, assets: this.cardAssets }),
            hint: plate(360, 24, 0.6, gold.glow),
            hand: this.create(Hand, { maxWidth: 392, cardWidth: 66, fan: 5, arc: 5, selectMode: 'single', reorder: false, playDistance: 0, assets: this.cardAssets }),
            you: portrait('player', this.config.names.you, 40),
            actions: this.create(ActionBar, {
                maxWidth: 330,
                buttonHeight: 46,
                font: 'serif',
                fontSize: 17,
                actions: [
                    { id: 'DISCARD', label: t.actions.discard, assets: gold.button('dark') },
                    { id: 'KNOCK', label: t.actions.knock, assets: gold.button('gold') },
                    { id: 'NEXT_HAND', label: t.actions.next, assets: gold.button('gold') },
                    { id: 'NEW_GAME', label: t.actions.newGame, assets: gold.button('gold') },
                ],
                visible: [],
            }),
            banner: this.create(Banner, { width: 330, height: 100, ...gold.banner() }),
        };
    }

    get cardAssets(): Partial<PlayingCardAssets> {
        return { style: 'classic', slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'), faces: this.cardFaces(DECK) };
    }

    /** A dialog in the gold look (the menu, the rules). */
    dialog(settings: { title: string; message?: string; buttons: { label: string; value: string; gold?: boolean }[] }): Modal {
        const look = this.gold.dialog();
        return this.create(Modal, {
            texts: { title: settings.title, message: settings.message ?? '' },
            buttons: settings.buttons.map((b) => ({ label: b.label, value: b.value, assets: b.gold ? look.gold : look.dark })),
            buttonLayout: 'column',
            font: 'serif',
            textColor: look.text,
            dismissValue: 'back',
            width: 320,
            assets: { dialog: look.dialog, dim: 0.6 },
        });
    }
}
