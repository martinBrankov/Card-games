import { ActionBar, Backdrop, Banner, CardPile, ChipStack, Hand, PlayerSeat, RadioGroup, Stepper, TextPlate, deckCards } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { BaccaratLogic } from './BaccaratLogic';
import type { BaccaratConfig } from './config';
import { BACCARAT_DECK, BET_SIDES, DEFAULT_RULES } from './rules';

/** All 52 cards: their faces come from the pack when it has them, else they are drawn. */
const DECK = deckCards(BACCARAT_DECK);

/** Everything on the baccarat table. */
export interface BaccaratComponents {
    backdrop: Backdrop;
    shoe: CardPile;
    discard: CardPile;
    dealerSeat: PlayerSeat;
    playerHand: Hand;
    bankerHand: Hand;
    /** „Играч · 7“ under the hand. */
    playerLabel: TextPlate;
    bankerLabel: TextPlate;
    /** The three categories with their odds; the chosen one is marked. */
    choice: RadioGroup;
    /** The choice and the stake in words. */
    chosenPlate: TextPlate;
    balancePlate: TextPlate;
    betChips: ChipStack;
    bank: ChipStack;
    betStepper: Stepper;
    actions: ActionBar;
    banner: Banner;
}

const CARD_WIDTH = 58;
const PILE_CARD_WIDTH = 50;
const HAND_WIDTH = 176;
const CHIP_SIZE = 28;

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('baccarat');

/**
 * Creates and configures the baccarat components and logic, and names the asset roles they use.
 * With a pack of the gold skin the table, seat, buttons and banner take the skin's pictures.
 */
export class BaccaratFactory extends GameFactory<BaccaratConfig, BaccaratComponents, BaccaratLogic> {
    protected readonly assetRoles = ['table', 'cardBack', 'opponent'];
    protected readonly optionalAssetRoles = [...GoldSkin.cardRoles, ...GoldSkin.casinoRoles, 'avatarDealer', 'betSpot', 'betSpotOn', ...DECK.map(cardFaceRole), ...GoldSkin.roles, ...GoldSkin.wideRoles, BACKGROUND];

    private get gold(): GoldSkin | null {
        return this.hasSkin(GOLD, GoldSkin.roles) ? new GoldSkin((role) => this.asset(role)) : null;
    }

    createLogic(): BaccaratLogic {
        return new BaccaratLogic();
    }

    createComponents(): BaccaratComponents {
        const gold = this.gold;
        const t = this.config.texts;
        return {
            backdrop: this.createBackdrop(gold),
            shoe: this.createPile(t.shoe),
            discard: this.createPile(t.discard),
            dealerSeat: this.create(PlayerSeat, {
                texts: { name: t.dealer, status: '' },
                avatarSize: gold ? 52 : 44,
                image: gold ? this.optionalAsset('avatarDealer') ?? gold.avatar('left') : this.asset('opponent'),
                formatScore: (total: number) => String(total),
                assets: gold ? gold.seat() : {},
            }),
            playerHand: this.createHand(),
            bankerHand: this.createHand(),
            playerLabel: this.createPlate(t.player, 168, gold),
            bankerLabel: this.createPlate(t.banker, 168, gold),
            choice: this.create(RadioGroup, {
                direction: 'horizontal',
                plates: { off: this.optionalAsset('betSpot'), on: this.optionalAsset('betSpotOn') },
                gap: 4,
                value: null,
                options: BET_SIDES.map((side) => ({ value: side, label: t.sides[side] })),
            }),
            chosenPlate: this.createPlate(t.noChoice, 250, gold),
            balancePlate: this.createPlate('', 150, gold),
            betChips: this.create(ChipStack, { assets: this.gold?.chips() ?? {}, amount: 0, showZero: false, chipSize: CHIP_SIZE, format: this.chips }),
            bank: this.create(ChipStack, { assets: this.gold?.chips() ?? {}, amount: this.rules.startingChips, showAmount: false, chipSize: CHIP_SIZE }),
            betStepper: this.createBetStepper(),
            actions: this.createActionBar(gold),
            banner: this.create(Banner, { width: 320, height: 92, ...gold?.banner() }),
        };
    }

    // ---------------------------------------------------------------- one method per kind of part

    private get rules() {
        return { ...DEFAULT_RULES, ...this.config.rules };
    }

    private createBackdrop(gold: GoldSkin | null): Backdrop {
        const { title, subtitle } = this.config.texts;
        return this.create(Backdrop, {
            texts: { title, subtitle },
            textY: 0.5,
            ...(gold ? { textAlpha: 0.22, ...gold.backdrop({ wide: this.hasSkin(GOLD, GoldSkin.wideRoles), cover: this.optionalAsset(BACKGROUND) }) } : { assets: { background: { texture: this.asset('table') } } }),
        });
    }

    private createPile(label: string): CardPile {
        return this.create(CardPile, {
            faceUp: false,
            cardWidth: PILE_CARD_WIDTH,
            texts: { label },
            showCount: true,
            assets: { slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'), faces: this.cardFaces(DECK) },
        });
    }

    private createHand(): Hand {
        return this.create(Hand, {
            maxWidth: HAND_WIDTH,
            cardWidth: CARD_WIDTH,
            fan: 6,
            arc: 3,
            selectMode: 'none',
            reorder: false,
            playDistance: 0,
            assets: { slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'), faces: this.cardFaces(DECK) },
        });
    }

    private createPlate(text: string, width: number, gold: GoldSkin | null): TextPlate {
        return this.create(TextPlate, { width, height: 36, texts: { text }, fontScale: 0.5, ...(gold ? { color: gold.cream, assets: { background: gold.namePlate(), icon: null } } : {}) });
    }

    private createBetStepper(): Stepper {
        const { minBet, maxBet, betStep } = this.rules;
        return this.create(Stepper, { pictures: this.gold?.stepper(), value: minBet, min: minBet, max: maxBet, step: betStep, valueWidth: 100, format: this.chips });
    }

    private createActionBar(gold: GoldSkin | null): ActionBar {
        const t = this.config.texts.actions;
        const dark = gold ? { assets: gold.button('dark') } : {};
        const main = gold ? { assets: gold.button('gold') } : {};
        return this.create(ActionBar, {
            maxWidth: 380,
            ...(gold ? { buttonHeight: 44, font: 'serif' as const } : {}),
            actions: [
                { id: 'DEAL', label: t.deal, icon: 'play', ...main },
                { id: 'NEXT_ROUND', label: t.next, icon: 'refresh', ...main },
                { id: 'NEW_GAME', label: t.newGame, icon: 'refresh', variant: 'danger', ...dark },
            ],
            visible: [],
        });
    }

    private readonly chips = (amount: number): string => String(amount);
}
