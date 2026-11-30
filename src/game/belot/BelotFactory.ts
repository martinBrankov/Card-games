import { ActionBar, Backdrop, Banner, Hand, Picture, Portrait, TeamScore, TrickArea, deckCards, type ButtonAssets, type DeepPartial, type PlayingCardAssets, type StateLook } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { BelotLogic } from './BelotLogic';
import type { BelotConfig } from './config';
import { BELOT_DECK, type Seat } from './rules';

/** Everything on the Belot table. */
export interface BelotComponents {
    backdrop: Backdrop;
    title: Picture;
    menu: ActionBar;
    score: TeamScore;
    portraits: Record<Seat, Portrait>;
    trick: TrickArea;
    hand: Hand;
    suits: ActionBar;
    calls: ActionBar;
    banner: Banner;
}

/**
 * 9-slice borders of the blank button / plate pictures, in points (the files are @2x: half their pixels).
 * Each corner holds the whole rounded frame. The pictures are drawn bigger than the buttons and plates,
 * so they are scaled to fit ('fit'): the frame keeps its shape and only the middle stretches.
 */
const BUTTON_SLICE: [number, number, number, number] = [22, 22, 22, 22];
/** Name plate (label@2x, 308 × 79 pt): a rounded end is ≈ 32 pt. */
const LABEL_SLICE: [number, number, number, number] = [32, 32, 32, 32];
/** Score plate (scoreboard@2x, 387 × 85 pt): a corner is ≈ 24 pt. */
const SCORE_SLICE: [number, number, number, number] = [24, 24, 24, 24];
const CREAM = 0xf3e6c4;
const DARK_BROWN = 0x2b1a0a;

/** The 32 cards: their faces come from the pack (card7C … cardAS) when it has them. */
const DECK = deckCards(BELOT_DECK);

const PORTRAITS: Record<Seat, { role: string; size: number; bubbleSide: 'top' | 'bottom' | 'left' | 'right' }> = {
    south: { role: 'avatarPlayer', size: 66, bubbleSide: 'top' },
    north: { role: 'avatarPartner', size: 84, bubbleSide: 'bottom' },
    west: { role: 'avatarLeft', size: 74, bubbleSide: 'right' },
    east: { role: 'avatarRight', size: 74, bubbleSide: 'left' },
};

/** Creates and configures the Belot components (the GPT design) and its logic. */
export class BelotFactory extends GameFactory<BelotConfig, BelotComponents, BelotLogic> {
    protected readonly assetRoles = [
        'surround',
        'board',
        'cardBack',
        'title',
        'menuButton',
        'label',
        'scorePlate',
        'buttonDark',
        'buttonGold',
        'suitClubs',
        'suitDiamonds',
        'suitHearts',
        'suitSpades',
        'avatarPlayer',
        'avatarPartner',
        'avatarLeft',
        'avatarRight',
    ];
    protected readonly optionalAssetRoles = DECK.map(cardFaceRole);

    createLogic(): BelotLogic {
        return new BelotLogic();
    }

    createComponents(): BelotComponents {
        return {
            backdrop: this.create(Backdrop, { assets: { background: { texture: this.asset('surround') }, board: this.asset('board') }, boardPadding: 2 }),
            title: this.create(Picture, { image: this.asset('title'), width: 142 }),
            menu: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: this.pictureButton('menuButton') }] }),
            score: this.createScore(),
            portraits: this.createPortraits(),
            trick: this.create(TrickArea, { cardWidth: 60, assets: this.cardAssets }),
            hand: this.createHand(),
            suits: this.createSuitBar(),
            calls: this.createCallBar(),
            banner: this.create(Banner, {
                width: 300,
                height: 96,
                font: 'serif',
                textColor: CREAM,
                assets: { info: this.plate('buttonDark'), success: this.plate('buttonDark'), warning: this.plate('buttonDark'), danger: this.plate('buttonDark') },
            }),
        };
    }

    /** The design's look for dialogs (the menu). */
    get menuLook() {
        return {
            dialog: this.plate('buttonDark'),
            dark: this.pictureButton('buttonDark', BUTTON_SLICE, CREAM),
            gold: this.pictureButton('buttonGold', BUTTON_SLICE, DARK_BROWN),
            text: CREAM,
        };
    }

    // ---------------------------------------------------------------- one method per kind of part

    get cardAssets(): Partial<PlayingCardAssets> {
        return { ...this.config.cards, style: 'classic', back: this.asset('cardBack'), faces: this.cardFaces(DECK) };
    }

    private createScore(): TeamScore {
        const { us, them } = this.config.texts;
        return this.create(TeamScore, { width: 146, height: 38, texts: { left: us, right: them }, assets: { background: this.plate('scorePlate', SCORE_SLICE) } });
    }

    private createPortraits(): Record<Seat, Portrait> {
        const portrait = (seat: Seat) =>
            this.create(Portrait, {
                size: PORTRAITS[seat].size,
                image: this.asset(PORTRAITS[seat].role),
                texts: { name: this.config.names[seat] },
                labelWidth: 104,
                labelHeight: 28,
                bubbleSide: PORTRAITS[seat].bubbleSide,
                textColor: CREAM,
                assets: { label: this.plate('label', LABEL_SLICE) },
            });
        return { south: portrait('south'), east: portrait('east'), north: portrait('north'), west: portrait('west') };
    }

    private createHand(): Hand {
        return this.create(Hand, {
            maxWidth: 390,
            cardWidth: 74,
            fan: 10,
            arc: 14,
            selectMode: 'single',
            reorder: false,
            playDistance: 0,
            assets: this.cardAssets,
        });
    }

    private createSuitBar(): ActionBar {
        const suit = (id: string, role: string) => ({ id, label: '', assets: this.pictureButton(role) });
        return this.create(ActionBar, {
            maxWidth: 4 * 46 + 3 * 10,
            buttonHeight: 46,
            gap: 10,
            actions: [suit('C', 'suitClubs'), suit('D', 'suitDiamonds'), suit('H', 'suitHearts'), suit('S', 'suitSpades')],
            visible: [],
        });
    }

    private createCallBar(): ActionBar {
        const b = this.config.texts.buttons;
        const dark = this.pictureButton('buttonDark', BUTTON_SLICE, CREAM);
        const gold = this.pictureButton('buttonGold', BUTTON_SLICE, DARK_BROWN);
        return this.create(ActionBar, {
            maxWidth: 384,
            buttonHeight: 42,
            gap: 8,
            font: 'serif',
            fontSize: 14,
            actions: [
                { id: 'PASS', label: b.pass, assets: dark },
                { id: 'NT', label: b.noTrumps, assets: dark },
                { id: 'AT', label: b.allTrumps, assets: gold },
                { id: 'DOUBLE', label: b.double, assets: dark },
                { id: 'REDOUBLE', label: b.redouble, assets: dark },
                { id: 'NEXT_HAND', label: b.nextHand, assets: gold },
                { id: 'NEW_MATCH', label: b.newMatch, assets: gold },
            ],
            visible: [],
        });
    }

    /** A button drawn from a picture in every state: pressed sinks a little, disabled fades. */
    private pictureButton(role: string, slice?: [number, number, number, number], content = CREAM): DeepPartial<ButtonAssets> {
        const background = { texture: this.asset(role), slice, scale: slice ? ('fit' as const) : undefined };
        const look = (extra: Partial<StateLook> = {}) => ({ background, content, alpha: 1, ...extra });
        const looks = { normal: look(), hover: look({ offsetY: -1 }), pressed: look({ offsetY: 2, alpha: 0.85 }), disabled: look({ alpha: 0.38 }) };
        return { active: looks, inactive: looks };
    }

    /** A framed picture as a background (plates, banner, dialog), scaled to fit so its frame keeps its shape. */
    private plate(role: string, slice: [number, number, number, number] = BUTTON_SLICE) {
        return { texture: this.asset(role), slice, scale: 'fit' as const };
    }
}
