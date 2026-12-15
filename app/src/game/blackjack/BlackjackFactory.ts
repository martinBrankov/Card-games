import { ActionBar, Backdrop, Banner, CardPile, ChipStack, Hand, PlayerSeat, Stepper, deckCards } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { BlackjackLogic } from './BlackjackLogic';
import type { BlackjackConfig } from './config';
import { BLACKJACK_DECK, DEFAULT_RULES } from './rules';

/** All 52 cards: their faces come from the pack (card2C … cardAS) when it has them, else they are drawn. */
const DECK = deckCards(BLACKJACK_DECK);

/** Everything on the blackjack table. */
export interface BlackjackComponents {
    backdrop: Backdrop;
    shoe: CardPile;
    discard: CardPile;
    dealerSeat: PlayerSeat;
    dealerHand: Hand;
    betChips: ChipStack;
    playerHand: Hand;
    playerSeat: PlayerSeat;
    bank: ChipStack;
    betStepper: Stepper;
    actions: ActionBar;
    banner: Banner;
}

const CARD_WIDTH = 76;
const PILE_CARD_WIDTH = 54;
const HAND_WIDTH = 300;
const CHIP_SIZE = 30;

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('blackjack');

/**
 * Creates and configures the blackjack components and logic, and names the asset roles they use.
 * With a pack of the gold skin the table, seats, buttons and banner take the skin's pictures.
 */
export class BlackjackFactory extends GameFactory<BlackjackConfig, BlackjackComponents, BlackjackLogic> {
    protected readonly assetRoles = ['table', 'cardBack', 'opponent'];
    protected readonly optionalAssetRoles = [...GoldSkin.cardRoles, ...GoldSkin.casinoRoles, 'avatarDealer', ...DECK.map(cardFaceRole), ...GoldSkin.roles, ...GoldSkin.wideRoles, BACKGROUND];

    /** The gold skin, when the pack is of it (known once the pack is loaded). */
    private get gold(): GoldSkin | null {
        return this.hasSkin(GOLD, GoldSkin.roles) ? new GoldSkin((role) => this.asset(role)) : null;
    }

    createLogic(): BlackjackLogic {
        return new BlackjackLogic();
    }

    createComponents(): BlackjackComponents {
        const gold = this.gold;
        return {
            backdrop: this.createBackdrop(gold),
            shoe: this.createPile(this.config.texts.shoe),
            discard: this.createPile(this.config.texts.discard),
            dealerSeat: this.createSeat(this.config.texts.dealer, gold ? this.optionalAsset('avatarDealer') ?? gold.avatar('left') : this.asset('opponent'), gold),
            dealerHand: this.createHand(),
            betChips: this.createChips(0, false),
            playerHand: this.createHand(),
            playerSeat: this.createSeat(this.config.playerName, gold ? gold.avatar('player') : null, gold),
            bank: this.createChips(this.rules.startingChips, true),
            betStepper: this.createBetStepper(),
            actions: this.createActionBar(gold),
            banner: this.create(Banner, { width: 300, height: 92, ...gold?.banner() }),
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
            textY: 0.47,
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

    private createSeat(name: string, image: string | null, gold: GoldSkin | null): PlayerSeat {
        return this.create(PlayerSeat, {
            texts: { name, status: '' },
            avatarSize: gold ? 56 : 48,
            image,
            formatScore: (total: number) => String(total),
            assets: gold ? gold.seat() : {},
        });
    }

    private createHand(): Hand {
        return this.create(Hand, {
            maxWidth: HAND_WIDTH,
            cardWidth: CARD_WIDTH,
            fan: 8,
            arc: 4,
            selectMode: 'none',
            reorder: false,
            playDistance: 0,
            assets: { slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'), faces: this.cardFaces(DECK) },
        });
    }

    private createChips(amount: number, showZero: boolean): ChipStack {
        return this.create(ChipStack, { assets: this.gold?.chips() ?? {}, amount, showZero, chipSize: CHIP_SIZE, format: this.money });
    }

    private createBetStepper(): Stepper {
        const { minBet, maxBet, betStep } = this.rules;
        return this.create(Stepper, { pictures: this.gold?.stepper(), value: minBet, min: minBet, max: maxBet, step: betStep, valueWidth: 110, format: this.money });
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
                { id: 'HIT', label: t.hit, icon: 'plus', ...main },
                { id: 'STAND', label: t.stand, variant: 'secondary', ...dark },
                { id: 'DOUBLE', label: t.double, variant: 'secondary', ...dark },
                { id: 'NEXT_ROUND', label: t.next, icon: 'refresh', ...main },
                { id: 'NEW_GAME', label: t.newGame, icon: 'refresh', variant: 'danger', ...dark },
            ],
            visible: [],
        });
    }

    private readonly money = (amount: number): string => `${amount.toLocaleString('bg-BG')} ${this.config.currency}`;
}
