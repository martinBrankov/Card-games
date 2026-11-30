import { ActionBar, Backdrop, Banner, CardPile, ChipStack, Hand, PlayerSeat, Stepper } from '../../components';
import { GameFactory } from '../base/GameFactory';
import type { GameAsset } from '../base/GameHost';
import { BlackjackLogic } from './BlackjackLogic';
import type { BlackjackConfig } from './config';
import { DEFAULT_RULES } from './rules';

/** Asset aliases the components refer to. The files come from `config.assets`. */
export const BLACKJACK_ASSETS = {
    felt: 'blackjack/felt',
    cardBack: 'blackjack/card-back',
    dealer: 'blackjack/dealer',
} as const;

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

/** Creates and configures the blackjack components and logic, and lists the assets they use. */
export class BlackjackFactory extends GameFactory<BlackjackConfig, BlackjackComponents, BlackjackLogic> {
    get assets(): readonly GameAsset[] {
        const files = this.config.assets;
        return [
            { alias: BLACKJACK_ASSETS.felt, src: files.felt },
            { alias: BLACKJACK_ASSETS.cardBack, src: files.cardBack },
            { alias: BLACKJACK_ASSETS.dealer, src: files.dealer },
        ];
    }

    createLogic(): BlackjackLogic {
        return new BlackjackLogic();
    }

    createComponents(): BlackjackComponents {
        return {
            backdrop: this.createBackdrop(),
            shoe: this.createPile(this.config.texts.shoe),
            discard: this.createPile(this.config.texts.discard),
            dealerSeat: this.createSeat(this.config.texts.dealer, BLACKJACK_ASSETS.dealer),
            dealerHand: this.createHand(),
            betChips: this.createChips(0, false),
            playerHand: this.createHand(),
            playerSeat: this.createSeat(this.config.playerName, null),
            bank: this.createChips(this.rules.startingChips, true),
            betStepper: this.createBetStepper(),
            actions: this.createActionBar(),
            banner: this.create(Banner, { width: 300, height: 92 }),
        };
    }

    // ---------------------------------------------------------------- one method per kind of part

    private get rules() {
        return { ...DEFAULT_RULES, ...this.config.rules };
    }

    private createBackdrop(): Backdrop {
        const { title, subtitle } = this.config.texts;
        return this.create(Backdrop, {
            texts: { title, subtitle },
            textY: 0.47,
            assets: { background: { texture: BLACKJACK_ASSETS.felt } },
        });
    }

    private createPile(label: string): CardPile {
        return this.create(CardPile, {
            faceUp: false,
            cardWidth: PILE_CARD_WIDTH,
            texts: { label },
            showCount: true,
            assets: { back: BLACKJACK_ASSETS.cardBack },
        });
    }

    private createSeat(name: string, image: string | null): PlayerSeat {
        return this.create(PlayerSeat, {
            texts: { name, status: '' },
            avatarSize: 48,
            image,
            formatScore: (total: number) => String(total),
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
            assets: { back: BLACKJACK_ASSETS.cardBack },
        });
    }

    private createChips(amount: number, showZero: boolean): ChipStack {
        return this.create(ChipStack, { amount, showZero, chipSize: CHIP_SIZE, format: this.money });
    }

    private createBetStepper(): Stepper {
        const { minBet, maxBet, betStep } = this.rules;
        return this.create(Stepper, { value: minBet, min: minBet, max: maxBet, step: betStep, valueWidth: 110, format: this.money });
    }

    private createActionBar(): ActionBar {
        const t = this.config.texts.actions;
        return this.create(ActionBar, {
            maxWidth: 380,
            actions: [
                { id: 'DEAL', label: t.deal, icon: 'play' },
                { id: 'HIT', label: t.hit, icon: 'plus' },
                { id: 'STAND', label: t.stand, variant: 'secondary' },
                { id: 'DOUBLE', label: t.double, variant: 'secondary' },
                { id: 'NEXT_ROUND', label: t.next, icon: 'refresh' },
                { id: 'NEW_GAME', label: t.newGame, icon: 'refresh', variant: 'danger' },
            ],
            visible: [],
        });
    }

    private readonly money = (amount: number): string => `${amount.toLocaleString('bg-BG')} ${this.config.currency}`;
}
