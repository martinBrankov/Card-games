import { ActionBar, Backdrop, Banner, Hand, Modal, Portrait, TextPlate, TrickArea, deckCards, type PlayingCardAssets } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin, type GoldAvatar } from '../skins/GoldSkin';
import { HeartsLogic } from './HeartsLogic';
import type { HeartsConfig } from './config';
import type { Seat } from './rules';

/** Everything on the „Сърца“ table. */
export interface HeartsComponents {
    backdrop: Backdrop;
    menu: ActionBar;
    /** „Ръка 3 · подаваш отсреща“ */
    header: TextPlate;
    portraits: Record<Seat, Portrait>;
    trick: TrickArea;
    hint: TextPlate;
    hand: Hand;
    actions: ActionBar;
    banner: Banner;
}

const DECK = deckCards('full');
const PORTRAITS: Record<Seat, { avatar: GoldAvatar; size: number; bubbleSide: 'top' | 'bottom' | 'left' | 'right' }> = {
    south: { avatar: 'player', size: 44, bubbleSide: 'top' },
    west: { avatar: 'left', size: 52, bubbleSide: 'right' },
    north: { avatar: 'partner', size: 52, bubbleSide: 'bottom' },
    east: { avatar: 'right', size: 52, bubbleSide: 'left' },
};
const BACKGROUND = GameFactory.backgroundRole('hearts');

/** Creates the „Сърца“ components in the gold skin (table, portraits, the trick in the middle, your hand) and the logic. */
export class HeartsFactory extends GameFactory<HeartsConfig, HeartsComponents, HeartsLogic> {
    protected readonly assetRoles = [...GoldSkin.roles, 'cardBack', 'menuButton'];
    protected readonly optionalAssetRoles = ['avatarMaria', ...GoldSkin.cardRoles, ...DECK.map(cardFaceRole), ...GoldSkin.wideRoles, BACKGROUND];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): HeartsLogic {
        return new HeartsLogic();
    }

    createComponents(): HeartsComponents {
        const gold = this.gold;
        const plate = (width: number, height: number, fontScale: number, color: number) => this.create(TextPlate, { width, height, fontScale, color, texts: { text: '' }, assets: { background: null, icon: null } });
        return {
            backdrop: this.create(Backdrop, gold.backdrop({ wide: this.hasSkin(GOLD, GoldSkin.wideRoles), cover: this.optionalAsset(BACKGROUND) })),
            menu: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: gold.pictureButton('menuButton') }] }),
            header: plate(300, 24, 0.62, gold.cream),
            portraits: {
                south: this.portrait('south'),
                west: this.portrait('west'),
                north: this.portrait('north'),
                east: this.portrait('east'),
            },
            trick: this.create(TrickArea, { cardWidth: 56, slots: { south: { x: 0, y: 62 }, west: { x: -64, y: 0, rotation: -0.05 }, north: { x: 0, y: -62, rotation: -0.03 }, east: { x: 64, y: 0, rotation: 0.05 } }, assets: this.cardAssets }),
            hint: plate(330, 24, 0.62, gold.glow),
            hand: this.create(Hand, { maxWidth: 392, cardWidth: 66, fan: 6, arc: 6, selectMode: 'none', reorder: false, playDistance: 0, assets: this.cardAssets }),
            actions: this.create(ActionBar, {
                maxWidth: 300,
                buttonHeight: 46,
                font: 'serif',
                fontSize: 17,
                actions: [
                    { id: 'PASS', label: this.config.texts.actions.pass, assets: gold.button('gold') },
                    { id: 'NEXT_HAND', label: this.config.texts.actions.next, assets: gold.button('gold') },
                    { id: 'NEW_GAME', label: this.config.texts.actions.newGame, assets: gold.button('gold') },
                ],
                visible: [],
            }),
            banner: this.create(Banner, { width: 320, height: 96, ...gold.banner() }),
        };
    }

    get cardAssets(): Partial<PlayingCardAssets> {
        return { style: 'classic', slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'), faces: this.cardFaces(DECK) };
    }

    private portrait(seat: Seat): Portrait {
        const look = PORTRAITS[seat];
        return this.create(Portrait, {
            size: look.size,
            image: (seat === 'east' ? this.optionalAsset('avatarMaria') : null) ?? this.gold.avatar(look.avatar),
            texts: { name: this.config.names[seat] },
            labelWidth: 96,
            labelHeight: 24,
            bubbleSide: look.bubbleSide,
            textColor: this.gold.cream,
            assets: this.gold.portrait(),
        });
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
