import { ActionBar, Backdrop, Banner, Hand, Portrait, TextPlate, TrickArea, deckCards, overlappingSlots, type PlayingCardAssets } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GoldSkin, type GoldAvatar } from '../skins/GoldSkin';
import { BridgeLogic } from './BridgeLogic';
import type { BridgeConfig } from './config';
import { LEVELS, SEATS, STRAINS, type Seat } from './rules';

/** Cards played to the trick: keep the corners visible within the central playing area. */
const TRICK_CARD = 78;

/** Everything on the Bridge table. */
export interface BridgeComponents {
    backdrop: Backdrop;
    menu: ActionBar;
    /** „Раздаване 1 · Раздава Север · Без зона“ */
    header: TextPlate;
    portraits: Record<Seat, Portrait>;
    /** One column of the bidding history per seat (the seat's name is written vertically along it). */
    history: Record<Seat, TextPlate>;
    /** The partner's hand: hidden (card backs) until the opening lead, then the open dummy. */
    top: Hand;
    /** What is going on: whose turn, the contract. */
    info: TextPlate;
    trick: TrickArea;
    /** Tricks won against the target. */
    tricks: TextPlate;
    /** What to do now. */
    hint: TextPlate;
    /** The result of the board, with its breakdown. */
    result: TextPlate;
    hand: Hand;
    levels: ActionBar;
    strains: ActionBar;
    calls: ActionBar;
    banner: Banner;
}

/** The 52 cards: their faces come from the pack when it has them. */
const DECK = deckCards('full');

const PORTRAITS: Record<Seat, { avatar: GoldAvatar; size: number; bubbleSide: 'top' | 'bottom' | 'left' | 'right' }> = {
    south: { avatar: 'player', size: 40, bubbleSide: 'top' },
    north: { avatar: 'partner', size: 52, bubbleSide: 'right' },
    west: { avatar: 'left', size: 52, bubbleSide: 'top' },
    east: { avatar: 'right', size: 52, bubbleSide: 'top' },
};

/** Shared full-screen scene, with the original table as a fallback. */
const BACKGROUND = GameFactory.backgroundRole('bridge');

/** Creates and configures the Bridge components (the GPT design, gold skin) and its logic. */
export class BridgeFactory extends GameFactory<BridgeConfig, BridgeComponents, BridgeLogic> {
    /** Bridge is made for the gold skin: it needs the skin's pictures plus its own. */
    protected readonly assetRoles = [...GoldSkin.roles, ...GoldSkin.wideRoles, 'cardBack', 'menuButton', 'suitClubs', 'suitDiamonds', 'suitHearts', 'suitSpades'];
    protected readonly optionalAssetRoles = [...DECK.map(cardFaceRole), BACKGROUND];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): BridgeLogic {
        return new BridgeLogic();
    }

    createComponents(): BridgeComponents {
        return {
            backdrop: this.create(Backdrop, this.gold.cardBackdrop(this.optionalAsset(BACKGROUND), true)),
            menu: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: this.gold.pictureButton('menuButton') }] }),
            header: this.plate(300, 24, 0.62),
            portraits: this.createPortraits(),
            history: Object.fromEntries(SEATS.map((seat) => [seat, this.createHistory(seat)])) as Record<Seat, TextPlate>,
            top: this.createHand(48, 380, 59),
            info: this.plate(320, 24, 0.62, this.gold.cream),
            trick: this.create(TrickArea, { cardWidth: TRICK_CARD, slots: overlappingSlots(TRICK_CARD, ['south', 'east', 'north', 'west'], 0.62), assets: this.cardAssets }),
            tricks: this.plate(284, 28, 0.55, this.gold.cream, this.gold.plate()),
            hint: this.plate(330, 22, 0.62, this.gold.glow).asHint(),
            result: this.plate(270, 170, 0.085, this.gold.cream, this.gold.plate(), true),
            hand: this.createHand(48, 392),
            levels: this.createLevels(),
            strains: this.createStrains(),
            calls: this.createCalls(),
            banner: this.create(Banner, { width: 300, height: 90, ...this.gold.banner() }),
        };
    }

    /** The design's look for dialogs (the menu). */
    get menuLook() {
        return this.gold.dialog();
    }

    get cardAssets(): Partial<PlayingCardAssets> {
        return { ...this.config.cards, style: 'classic', back: this.asset('cardBack'), faces: this.cardFaces(DECK) };
    }

    // ---------------------------------------------------------------- one method per kind of part

    private createHistory(seat: Seat): TextPlate {
        return this.create(TextPlate, {
            width: 56, height: 150, fontScale: 0.1, color: this.gold.cream, multiline: true, padding: 6,
            sideHeading: this.config.texts.seats[seat], texts: { text: '' }, assets: { background: null, icon: null },
        });
    }

    private plate(width: number, height: number, fontScale: number, color: number = this.gold.cream, background: ReturnType<GoldSkin['plate']> | null = null, multiline = false): TextPlate {
        return this.create(TextPlate, { width, height, fontScale, color, multiline, padding: multiline ? 6 : null, texts: { text: '' }, assets: { background, icon: null } });
    }

    private createPortraits(): Record<Seat, Portrait> {
        const portrait = (seat: Seat) =>
            this.create(Portrait, {
                size: PORTRAITS[seat].size, backWidth: 48, cardBack: this.asset('cardBack'),
                image: this.gold.avatar(PORTRAITS[seat].avatar),
                texts: { name: this.config.texts.seats[seat] },
                showLabel: seat !== 'south',
                labelWidth: 62,
                labelHeight: 22,
                bubbleSide: PORTRAITS[seat].bubbleSide,
                textColor: this.gold.cream,
                assets: { label: this.gold.namePlate(), glow: this.gold.glow },
            });
        return { south: portrait('south'), east: portrait('east'), north: portrait('north'), west: portrait('west') };
    }

    private createHand(cardWidth: number, maxWidth: number, fanLimit = 78): Hand {
        return this.create(Hand, { maxWidth, cardWidth, fanLimit, fan: 6, arc: 6, selectMode: 'single', reorder: false, playDistance: 0, assets: this.cardAssets });
    }

    private createLevels(): ActionBar {
        const dark = this.gold.button('dark');
        return this.create(ActionBar, {
            maxWidth: 7 * 38 + 6 * 5,
            buttonHeight: 38,
            gap: 5,
            font: 'serif',
            fontSize: 17,
            actions: LEVELS.map((level) => ({ id: `L${level}`, label: String(level), assets: dark })),
            visible: [],
        });
    }

    private createStrains(): ActionBar {
        const suit = (id: string, role: string) => ({ id, label: '', assets: this.gold.pictureButton(role) });
        return this.create(ActionBar, {
            maxWidth: 5 * 52 + 4 * 6,
            buttonHeight: 40,
            gap: 6,
            font: 'serif',
            fontSize: 17,
            actions: STRAINS.map((strain) =>
                strain === 'NT'
                    ? { id: 'NT', label: this.config.texts.strains.NT, assets: this.gold.button('dark') }
                    : suit(strain, { C: 'suitClubs', D: 'suitDiamonds', H: 'suitHearts', S: 'suitSpades' }[strain]),
            ),
            visible: [],
        });
    }

    private createCalls(): ActionBar {
        const b = this.config.texts.buttons;
        const dark = this.gold.button('dark');
        const gold = this.gold.button('gold');
        return this.create(ActionBar, {
            maxWidth: 384,
            buttonHeight: 42,
            gap: 6,
            font: 'serif',
            fontSize: 14,
            actions: [
                { id: 'PASS', label: b.pass, assets: dark },
                { id: 'DOUBLE', label: b.double, assets: dark },
                { id: 'REDOUBLE', label: b.redouble, assets: dark },
                { id: 'BID', label: b.bid, assets: gold },
                { id: 'NEXT_HAND', label: b.nextHand, assets: gold },
                { id: 'RESTART', label: this.config.texts.menu.newGame, assets: dark },
            ],
            visible: [],
        });
    }
}
