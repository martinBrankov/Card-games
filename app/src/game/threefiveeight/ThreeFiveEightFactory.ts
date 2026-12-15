import { ActionBar, Backdrop, Banner, Hand, Portrait, ScoreBoard, TrickArea, deckCards, type PlayingCardAssets } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GoldSkin, type GoldAvatar } from '../skins/GoldSkin';
import { ThreeFiveEightLogic } from './ThreeFiveEightLogic';
import type { ThreeFiveEightConfig } from './config';
import { SEATS, type Seat } from './rules';

/** Everything on the 3-5-8 table. */
export interface ThreeFiveEightComponents {
    backdrop: Backdrop;
    menu: ActionBar;
    portraits: Record<Seat, Portrait>;
    /** The kitty: four cards face down on the table, for everyone to see. */
    kitty: Hand;
    /** Cards waiting above your hand (the kitty, a card you got) until you confirm. */
    stage: Hand;
    trick: TrickArea;
    hand: Hand;
    trumps: ActionBar;
    actions: ActionBar;
    banner: Banner;
    scores: ScoreBoard;
}

/** All 52 cards: their faces come from the pack. */
const DECK = deckCards('full');

const PORTRAITS: Record<Seat, { avatar: GoldAvatar; size: number; bubbleSide: 'top' | 'bottom' | 'left' | 'right' }> = {
    south: { avatar: 'player', size: 66, bubbleSide: 'top' },
    west: { avatar: 'left', size: 74, bubbleSide: 'bottom' },
    east: { avatar: 'right', size: 74, bubbleSide: 'bottom' },
};

/** Where each player's card lands around the trick's center. */
const TRICK_SLOTS = {
    south: { x: 0, y: 56, rotation: 0 },
    east: { x: 58, y: -26, rotation: 0.06 },
    west: { x: -58, y: -26, rotation: -0.06 },
};

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('358');

/** Creates the 3-5-8 components in the gold skin (the GPT design) and its logic. */
export class ThreeFiveEightFactory extends GameFactory<ThreeFiveEightConfig, ThreeFiveEightComponents, ThreeFiveEightLogic> {
    protected readonly assetRoles = [...GoldSkin.roles, ...GoldSkin.wideRoles, 'cardBack', 'menuButton', 'suitClubs', 'suitDiamonds', 'suitHearts', 'suitSpades'];
    protected readonly optionalAssetRoles = [...GoldSkin.cardRoles, ...DECK.map(cardFaceRole), BACKGROUND];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): ThreeFiveEightLogic {
        return new ThreeFiveEightLogic();
    }

    createComponents(): ThreeFiveEightComponents {
        const t = this.config.texts;
        return {
            backdrop: this.create(Backdrop, { ...this.gold.backdrop({ wide: true, cover: this.optionalAsset(BACKGROUND) }), texts: { title: t.title, subtitle: t.subtitle }, textY: 0.36 }),
            menu: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: this.gold.pictureButton('menuButton') }] }),
            portraits: this.createPortraits(),
            kitty: this.create(Hand, { maxWidth: 4 * 50, cardWidth: 46, fan: 0, arc: 0, faceUp: false, selectMode: 'none', reorder: false, playDistance: 0, disabled: true, assets: this.cardAssets }),
            stage: this.create(Hand, { maxWidth: 4 * 64, cardWidth: 58, fan: 0, arc: 0, selectMode: 'single', reorder: false, playDistance: 0, assets: this.cardAssets }),
            trick: this.create(TrickArea, { cardWidth: 58, slots: TRICK_SLOTS, assets: this.cardAssets }),
            hand: this.createHand(),
            trumps: this.createTrumpBar(),
            actions: this.createActionBar(),
            banner: this.create(Banner, { width: 320, height: 96, ...this.gold.banner() }),
            scores: this.create(ScoreBoard, { players: SEATS.map((s) => this.config.names[s]), width: 300, visibleRounds: 9, texts: { title: t.scoreTitle, total: t.total } }),
        };
    }

    /** The design's look for dialogs (the menu). */
    get menuLook() {
        return this.gold.dialog();
    }

    get cardAssets(): Partial<PlayingCardAssets> {
        return { ...this.config.cards, style: 'classic', slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'), faces: this.cardFaces(DECK) };
    }

    private createPortraits(): Record<Seat, Portrait> {
        const portrait = (seat: Seat) =>
            this.create(Portrait, {
                size: PORTRAITS[seat].size,
                image: this.gold.avatar(PORTRAITS[seat].avatar),
                texts: { name: this.config.names[seat] },
                labelWidth: 112,
                labelHeight: 28,
                bubbleSide: PORTRAITS[seat].bubbleSide,
                textColor: this.gold.cream,
                assets: this.gold.portrait(),
            });
        return { south: portrait('south'), east: portrait('east'), west: portrait('west') };
    }

    private createHand(): Hand {
        return this.create(Hand, {
            maxWidth: 390,
            cardWidth: 62,
            fan: 12,
            arc: 12,
            selectMode: 'single',
            reorder: false,
            playDistance: 0,
            assets: this.cardAssets,
        });
    }

    private createTrumpBar(): ActionBar {
        const suit = (id: string, role: string) => ({ id, label: '', assets: this.gold.pictureButton(role) });
        return this.create(ActionBar, {
            maxWidth: 4 * 46 + 4 * 8 + 96,
            buttonHeight: 46,
            gap: 8,
            font: 'serif',
            fontSize: 14,
            actions: [suit('C', 'suitClubs'), suit('D', 'suitDiamonds'), suit('H', 'suitHearts'), suit('S', 'suitSpades'), { id: 'NT', label: this.config.texts.noTrumps, assets: this.gold.button('dark') }],
            visible: [],
        });
    }

    private createActionBar(): ActionBar {
        const b = this.config.texts.buttons;
        const gold = this.gold.button('gold');
        return this.create(ActionBar, {
            maxWidth: 300,
            buttonHeight: 42,
            gap: 8,
            font: 'serif',
            fontSize: 15,
            actions: [
                { id: 'CONFIRM', label: b.confirm, assets: gold },
                { id: 'NEXT_HAND', label: b.nextHand, assets: gold },
                { id: 'NEW_MATCH', label: b.newMatch, assets: gold },
            ],
            visible: [],
        });
    }
}
