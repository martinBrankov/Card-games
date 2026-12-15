import { ActionBar, Backdrop, Banner, CardPile, Hand, Modal, Portrait, TextPlate, deckCards, type PlayingCardAssets } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin, type GoldAvatar } from '../skins/GoldSkin';
import { MacaoLogic } from './MacaoLogic';
import type { MacaoConfig } from './config';
import { DEMANDABLE, SUITS, type Seat } from './rules';

/** Everything on the „Макао“ table. */
export interface MacaoComponents {
    backdrop: Backdrop;
    menu: ActionBar;
    header: TextPlate;
    portraits: Record<Seat, Portrait>;
    stock: CardPile;
    pile: CardPile;
    hint: TextPlate;
    hand: Hand;
    actions: ActionBar;
    /** ♠ ♥ ♦ ♣ for an ace. */
    suits: ActionBar;
    /** 5 … 10 and „Нищо“ for a jack. */
    ranks: ActionBar;
    banner: Banner;
}

const DECK = deckCards('full');
const AVATARS: Record<Seat, GoldAvatar> = { south: 'player', west: 'left', north: 'partner', east: 'right' };
const BACKGROUND = GameFactory.backgroundRole('macao');

/** Creates the „Макао“ components in the gold skin (the table, three opponents, the stock and the pile, your hand, the choosers) and the logic. */
export class MacaoFactory extends GameFactory<MacaoConfig, MacaoComponents, MacaoLogic> {
    protected readonly assetRoles = [...GoldSkin.roles, 'cardBack', 'menuButton'];
    protected readonly optionalAssetRoles = ['avatarMaria', ...GoldSkin.cardRoles, ...DECK.map(cardFaceRole), ...GoldSkin.wideRoles, BACKGROUND];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): MacaoLogic {
        return new MacaoLogic();
    }

    createComponents(): MacaoComponents {
        const gold = this.gold;
        const t = this.config.texts;
        const plate = (width: number, height: number, fontScale: number, color: number) => this.create(TextPlate, { width, height, fontScale, color, texts: { text: '' }, assets: { background: null, icon: null } });
        const portrait = (seat: Seat) =>
            this.create(Portrait, { size: seat === 'south' ? 44 : 52, image: (seat === 'east' ? this.optionalAsset('avatarMaria') : null) ?? gold.avatar(AVATARS[seat]), texts: { name: this.config.names[seat] }, labelWidth: 96, labelHeight: 24, bubbleSide: seat === 'east' ? 'left' : seat === 'north' ? 'bottom' : 'right', textColor: gold.cream, assets: gold.portrait() });
        const bar = (actions: { id: string; label: string; gold?: boolean }[], maxWidth: number, fontSize = 17) =>
            this.create(ActionBar, { maxWidth, buttonHeight: 46, gap: 6, font: 'serif', fontSize, actions: actions.map((a) => ({ id: a.id, label: a.label, assets: gold.button(a.gold ? 'gold' : 'dark') })), visible: [] });
        return {
            backdrop: this.create(Backdrop, gold.backdrop({ wide: this.hasSkin(GOLD, GoldSkin.wideRoles), cover: this.optionalAsset(BACKGROUND) })),
            menu: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: gold.pictureButton('menuButton') }] }),
            header: plate(300, 24, 0.62, gold.cream),
            portraits: { south: portrait('south'), west: portrait('west'), north: portrait('north'), east: portrait('east') },
            stock: this.create(CardPile, { faceUp: false, cardWidth: 66, texts: { label: t.stock }, showCount: true, assets: this.cardAssets }),
            pile: this.create(CardPile, { faceUp: true, cardWidth: 66, texts: { label: t.pile }, showCount: false, assets: this.cardAssets }),
            hint: plate(370, 24, 0.58, gold.glow),
            hand: this.create(Hand, { maxWidth: 392, cardWidth: 66, fan: 6, arc: 6, selectMode: 'single', reorder: false, playDistance: 0, assets: this.cardAssets }),
            actions: bar([{ id: 'DRAW', label: t.actions.draw, gold: true }, { id: 'PASS', label: t.actions.pass }, { id: 'NEXT_ROUND', label: t.actions.next, gold: true }], 300),
            suits: bar(SUITS.map((s) => ({ id: s, label: t.suits[s] })), 300, 22),
            ranks: bar([...DEMANDABLE.map((r) => ({ id: r, label: r })), { id: 'NONE', label: t.actions.noDemand }], 392, 16),
            banner: this.create(Banner, { width: 330, height: 96, ...gold.banner() }),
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
