import { ActionBar, Backdrop, Banner, CardPile, Hand, MeldRow, Modal, Portrait, TextPlate, deckCards, type PlayingCardAssets } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { CanastaLogic } from './CanastaLogic';
import type { CanastaConfig } from './config';

/** Everything on the „Канаста“ table. */
export interface CanastaComponents {
    backdrop: Backdrop;
    menu: ActionBar;
    header: TextPlate;
    georgi: Portrait;
    hostSeat?: Portrait;
    georgiMelds: MeldRow;
    stock: CardPile;
    pile: CardPile;
    myMelds: MeldRow;
    hint: TextPlate;
    hand: Hand;
    actions: ActionBar;
    banner: Banner;
}

const DECK = deckCards('full');
const BACKGROUND = GameFactory.backgroundRole('canasta');

/** Creates the „Канаста“ components in the gold skin (the table, Георги and his melds, the stock and the pile, your melds and hand) and the logic. */
export class CanastaFactory extends GameFactory<CanastaConfig, CanastaComponents, CanastaLogic> {
    protected readonly assetRoles = [...GoldSkin.roles, 'cardBack', 'menuButton'];
    protected readonly optionalAssetRoles = [...DECK.map(cardFaceRole), ...GoldSkin.wideRoles, BACKGROUND];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): CanastaLogic {
        return new CanastaLogic();
    }

    createComponents(spectating = false): CanastaComponents {
        const gold = this.gold;
        const t = this.config.texts;
        const plate = (width: number, height: number, fontScale: number, color: number) => this.create(TextPlate, { width, height, fontScale, color, texts: { text: '' }, assets: { background: null, icon: null } });
        const melds = (width: number) => this.create(MeldRow, { width, cardWidth: 32, step: 9, rows: 2, assets: { ...this.cardAssets, glow: gold.glow, label: gold.cream } });
        return {
            backdrop: this.create(Backdrop, gold.cardBackdrop(this.optionalAsset(BACKGROUND), this.hasSkin(GOLD, GoldSkin.wideRoles))),
            menu: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: gold.pictureButton('menuButton') }] }),
            header: plate(300, 24, 0.56, gold.cream),
            georgi: this.create(Portrait, { size: 44, image: gold.avatar('left'), texts: { name: this.config.names.georgi }, labelWidth: 96, labelHeight: 22, bubbleSide: 'bottom', textColor: gold.cream, assets: { label: gold.namePlate(), glow: gold.glow } }),
            hostSeat: spectating ? this.create(Portrait, { size: 44, image: gold.avatar('player'), texts: { name: this.config.names.you }, labelWidth: 120, labelHeight: 22, textColor: gold.cream, assets: { label: gold.namePlate(), glow: gold.glow } }) : undefined,
            georgiMelds: melds(282),
            stock: this.create(CardPile, { faceUp: false, cardWidth: 72, texts: { label: t.stock }, showCount: true, assets: this.cardAssets }),
            pile: this.create(CardPile, { faceUp: true, cardWidth: 72, texts: { label: t.pile }, showCount: true, assets: this.cardAssets }),
            myMelds: melds(380),
            hint: plate(380, 24, 0.55, gold.glow).asHint(),
            hand: this.create(Hand, { maxWidth: 392, cardWidth: 56, fanLimit: 76, fan: 4, arc: 4, selectMode: 'multi', reorder: false, playDistance: 0, assets: this.cardAssets }),
            actions: this.create(ActionBar, {
                maxWidth: 360,
                buttonHeight: 46,
                font: 'serif',
                fontSize: 16,
                actions: [
                    { id: 'MELD', label: t.actions.meld, assets: gold.button('gold') },
                    { id: 'DISCARD', label: t.actions.discard, assets: gold.button('dark') },
                    { id: 'NEXT_HAND', label: t.actions.next, assets: gold.button('gold') },
                    { id: 'NEW_GAME', label: t.actions.newGame, assets: gold.button('gold') },
                ],
                visible: [],
            }),
            banner: this.create(Banner, { width: 352, height: 138, ...gold.banner() }),
        };
    }

    get cardAssets(): Partial<PlayingCardAssets> {
        return { style: 'classic', back: this.asset('cardBack'), faces: this.cardFaces(DECK) };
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
            width: 352,
            assets: { dialog: look.dialog, dim: 0.6 },
        });
    }
}
