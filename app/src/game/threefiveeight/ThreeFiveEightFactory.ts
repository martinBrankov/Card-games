import { Modal, ActionBar, Backdrop, Banner, Hand, Portrait, ScoreBoard, TextPlate, TrickArea, deckCards, overlappingSlots, type PlayingCardAssets } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { messagePlate } from '../base/messages';
import { cardFaceRole } from '../base/GameHost';
import { GoldSkin, type GoldAvatar, type GoldDialog } from '../skins/GoldSkin';
import { ThreeFiveEightLogic } from './ThreeFiveEightLogic';
import type { ThreeFiveEightConfig } from './config';
import { SEATS, type Seat } from './rules';

/** Everything on the 3-5-8 table. */
export interface ThreeFiveEightComponents {
    backdrop: Backdrop;
    menu: ActionBar;
    /** What the players are told. */
    message: TextPlate;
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
    south: { avatar: 'player', size: 58, bubbleSide: 'top' },
    west: { avatar: 'left', size: 74, bubbleSide: 'bottom' },
    east: { avatar: 'right', size: 74, bubbleSide: 'bottom' },
};

/** Where each player's card lands around the trick's center. */
/** Cards played to the trick: keep the corners visible within the central playing area. */
const TRICK_CARD = 84;
const TRICK_SLOTS = overlappingSlots(TRICK_CARD, ['south', 'east', 'west']);

/** Shared full-screen scene, with the original table as a fallback. */
const BACKGROUND = GameFactory.backgroundRole('358');

/** Creates the 3-5-8 components in the gold skin (the GPT design) and its logic. */
export class ThreeFiveEightFactory extends GameFactory<ThreeFiveEightConfig, ThreeFiveEightComponents, ThreeFiveEightLogic> {
    protected readonly assetRoles = [...GoldSkin.roles, ...GoldSkin.wideRoles, 'cardBack', 'menuButton', 'suitClubs', 'suitDiamonds', 'suitHearts', 'suitSpades'];
    protected readonly optionalAssetRoles = [...DECK.map(cardFaceRole), BACKGROUND];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): ThreeFiveEightLogic {
        return new ThreeFiveEightLogic();
    }

    createComponents(): ThreeFiveEightComponents {
        const t = this.config.texts;
        return {
            backdrop: this.create(Backdrop, this.gold.cardBackdrop(this.optionalAsset(BACKGROUND), true)),
            menu: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: this.gold.pictureButton('menuButton') }] }),
            message: this.create(TextPlate, messagePlate(this.gold.glow)).asHint(false),
            portraits: this.createPortraits(),
            kitty: this.create(Hand, { maxWidth: 240, cardWidth: 66, spread: 0.51, fan: 0, arc: 0, faceUp: false, selectMode: 'none', reorder: false, playDistance: 0, disabled: true, assets: this.cardAssets }),
            stage: this.create(Hand, { maxWidth: 300, cardWidth: 70, spread: 0.88, fan: 0, arc: 0, selectMode: 'single', reorder: false, playDistance: 0, assets: this.cardAssets }),
            trick: this.create(TrickArea, { cardWidth: TRICK_CARD, slots: TRICK_SLOTS, assets: this.cardAssets }),
            hand: this.createHand(),
            trumps: this.createTrumpBar(),
            actions: this.createActionBar(),
            banner: this.create(Banner, { width: 320, height: 96, ...this.gold.banner() }),
            scores: this.create(ScoreBoard, { players: SEATS.map((s) => this.config.names[s]), width: 300, visibleRounds: 6, texts: { title: t.scoreTitle, total: t.total } }),
        };
    }

    /** The menu. */
    dialog(settings: GoldDialog): Modal {
        return this.create(Modal, this.gold.modal(settings, 330));
    }

    get cardAssets(): Partial<PlayingCardAssets> {
        return { ...this.config.cards, style: 'classic', back: this.asset('cardBack'), faces: this.cardFaces(DECK) };
    }

    private createPortraits(): Record<Seat, Portrait> {
        const portrait = (seat: Seat) =>
            this.create(Portrait, {
                cardBack: this.asset('cardBack'), backWidth: 26, fanBacks: true,
                size: PORTRAITS[seat].size,
                image: this.gold.avatar(PORTRAITS[seat].avatar),
                texts: { name: this.config.names[seat] },
                labelWidth: 112,
                labelHeight: 28,
                bubbleSide: PORTRAITS[seat].bubbleSide,
                textColor: this.gold.cream,
                assets: { label: this.gold.namePlate(), glow: this.gold.glow },
            });
        return { south: portrait('south'), east: portrait('east'), west: portrait('west') };
    }

    private createHand(): Hand {
        return this.create(Hand, {
            maxWidth: 390,
            cardWidth: 60,
            fanLimit: 72,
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
                { id: 'west', label: this.config.names.west, assets: gold },
                { id: 'east', label: this.config.names.east, assets: gold },
                { id: 'CONFIRM', label: b.confirm, assets: gold },
                { id: 'NEXT_HAND', label: b.nextHand, assets: gold },
                { id: 'NEW_MATCH', label: b.newMatch, assets: gold },
            ],
            visible: [],
        });
    }
}
