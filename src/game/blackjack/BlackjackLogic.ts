import { assign, emit, enqueueActions, not, setup } from 'xstate';
import type { CardData } from '../../components';
import { GameLogic } from '../base/GameLogic';
import {
    DEFAULT_RULES,
    decideOutcome,
    handValue,
    isBlackjack,
    isBust,
    isValidBet,
    maxBetFor,
    newShoe,
    payoutFor,
    type BlackjackRules,
    type Outcome,
    type Seat,
} from './rules';

export interface BlackjackInput {
    rules?: Partial<BlackjackRules>;
    /** Makes a shuffled shoe. Tests pass a stacked one. */
    shuffle?: (decks: number) => CardData[];
}

export interface BlackjackContext {
    rules: BlackjackRules;
    shuffle: (decks: number) => CardData[];
    /** Cards left to deal; the last one is on top. */
    shoe: CardData[];
    player: CardData[];
    dealer: CardData[];
    /** The dealer's second card is still face down. */
    holeHidden: boolean;
    balance: number;
    bet: number;
    outcome: Outcome | null;
    payout: number;
}

/** What the player can do. */
export type BlackjackEvent =
    | { type: 'SET_BET'; amount: number }
    | { type: 'DEAL' }
    | { type: 'HIT' }
    | { type: 'STAND' }
    | { type: 'DOUBLE' }
    | { type: 'NEXT_ROUND' }
    | { type: 'NEW_GAME' };

/** What the logic announces, so the game can show it. */
export type BlackjackEmitted =
    | { type: 'shuffled'; shoe: CardData[] }
    | { type: 'betPlaced'; amount: number; balance: number }
    | { type: 'cardDealt'; to: Seat; card: CardData; faceDown: boolean }
    | { type: 'holeRevealed'; card: CardData }
    | { type: 'roundSettled'; outcome: Outcome; bet: number; payout: number; balance: number }
    | { type: 'tableCleared' }
    | { type: 'bankrupt' }
    | { type: 'newGame'; balance: number };

/** State tags the game uses to pick which actions to show. */
export type BlackjackPhase = 'betting' | 'playing' | 'roundOver' | 'gameOver';

function createContext(input: BlackjackInput): BlackjackContext {
    const rules = { ...DEFAULT_RULES, ...input.rules };
    return {
        rules,
        shuffle: input.shuffle ?? ((decks) => newShoe(decks)),
        shoe: [],
        player: [],
        dealer: [],
        holeHidden: false,
        balance: rules.startingChips,
        bet: rules.minBet,
        outcome: null,
        payout: 0,
    };
}

/** The first four cards go player, dealer, player, dealer (face down). */
function nextInitialCard(context: BlackjackContext): { to: Seat; faceDown: boolean } {
    const dealt = context.player.length + context.dealer.length;
    return { to: dealt % 2 === 0 ? 'player' : 'dealer', faceDown: dealt === 3 };
}

function withCard(context: BlackjackContext, seat: Seat, card: CardData): Pick<BlackjackContext, 'player'> | Pick<BlackjackContext, 'dealer'> {
    return seat === 'player' ? { player: [...context.player, card] } : { dealer: [...context.dealer, card] };
}

function fitBet(bet: number, context: BlackjackContext): number {
    return Math.max(context.rules.minBet, Math.min(bet, maxBetFor(context.balance, context.rules)));
}

const blackjackMachine = setup({
    types: {
        input: {} as BlackjackInput,
        context: {} as BlackjackContext,
        events: {} as BlackjackEvent,
        emitted: {} as BlackjackEmitted,
        tags: {} as BlackjackPhase,
    },

    delays: {
        deal: ({ context }) => context.rules.dealDelay,
        dealer: ({ context }) => context.rules.dealerDelay,
        result: ({ context }) => context.rules.resultDelay,
        clear: ({ context }) => context.rules.clearDelay,
    },

    guards: {
        validBet: ({ context, event }) => event.type === 'SET_BET' && isValidBet(event.amount, context.balance, context.rules),
        canAffordBet: ({ context }) => isValidBet(context.bet, context.balance, context.rules),
        initialDealDone: ({ context }) => context.player.length + context.dealer.length >= 4,
        someoneHasBlackjack: ({ context }) => isBlackjack(context.player) || isBlackjack(context.dealer),
        canDouble: ({ context }) => context.player.length === 2 && context.balance >= context.bet,
        playerBust: ({ context }) => isBust(context.player),
        playerHas21: ({ context }) => handValue(context.player).total === 21,
        dealerMustDraw: ({ context }) => handValue(context.dealer).total < context.rules.dealerStandsOn,
        isBroke: ({ context }) => context.balance < context.rules.minBet,
        shoeIsLow: ({ context }) => context.shoe.length < context.rules.reshuffleBelow,
    },

    actions: {
        shuffleShoe: enqueueActions(({ context, enqueue }) => {
            const shoe = context.shuffle(context.rules.decks);
            enqueue.assign({ shoe });
            enqueue.emit({ type: 'shuffled', shoe });
        }),

        fitBetToBalance: assign({ bet: ({ context }) => fitBet(context.bet, context) }),

        setBet: assign({ bet: ({ context, event }) => (event.type === 'SET_BET' ? event.amount : context.bet) }),

        placeBet: enqueueActions(({ context, enqueue }) => {
            const balance = context.balance - context.bet;
            enqueue.assign({ balance });
            enqueue.emit({ type: 'betPlaced', amount: context.bet, balance });
        }),

        doubleBet: enqueueActions(({ context, enqueue }) => {
            const balance = context.balance - context.bet;
            enqueue.assign({ balance, bet: context.bet * 2 });
            enqueue.emit({ type: 'betPlaced', amount: context.bet, balance });
        }),

        /** Top card of the shoe to a seat (a fresh shoe if it ran out). */
        deal: enqueueActions(({ context, enqueue }, params: { to: Seat; faceDown: boolean }) => {
            let shoe = context.shoe;
            if (shoe.length === 0) {
                shoe = context.shuffle(context.rules.decks);
                enqueue.emit({ type: 'shuffled', shoe });
            }
            const card = shoe[shoe.length - 1];
            enqueue.assign({
                ...withCard(context, params.to, card),
                shoe: shoe.slice(0, -1),
                holeHidden: context.holeHidden || params.faceDown,
            });
            enqueue.emit({ type: 'cardDealt', to: params.to, card, faceDown: params.faceDown });
        }),

        revealHole: enqueueActions(({ context, enqueue }) => {
            if (!context.holeHidden) return;
            enqueue.assign({ holeHidden: false });
            enqueue.emit({ type: 'holeRevealed', card: context.dealer[1] });
        }),

        settleRound: enqueueActions(({ context, enqueue }) => {
            const outcome = decideOutcome(context.player, context.dealer);
            const payout = payoutFor(outcome, context.bet, context.rules);
            const balance = context.balance + payout;
            enqueue.assign({ outcome, payout, balance });
            enqueue.emit({ type: 'roundSettled', outcome, bet: context.bet, payout, balance });
        }),

        clearTable: enqueueActions(({ context, enqueue }) => {
            enqueue.assign({ player: [], dealer: [], holeHidden: false, outcome: null, payout: 0, bet: fitBet(context.bet, context) });
            enqueue.emit({ type: 'tableCleared' });
        }),

        announceBankrupt: emit({ type: 'bankrupt' }),

        resetBalance: enqueueActions(({ context, enqueue }) => {
            const balance = context.rules.startingChips;
            enqueue.assign({ balance, bet: context.rules.minBet });
            enqueue.emit({ type: 'newGame', balance });
        }),
    },
}).createMachine({
    id: 'blackjack',
    context: ({ input }) => createContext(input),
    initial: 'shuffling',
    states: {
        shuffling: {
            entry: 'shuffleShoe',
            always: 'betting',
        },

        betting: {
            tags: 'betting',
            entry: 'fitBetToBalance',
            on: {
                SET_BET: { guard: 'validBet', actions: 'setBet' },
                DEAL: { guard: 'canAffordBet', target: 'dealing', actions: 'placeBet' },
            },
        },

        dealing: {
            tags: 'playing',
            entry: { type: 'deal', params: ({ context }) => nextInitialCard(context) },
            after: {
                deal: [{ guard: 'initialDealDone', target: 'checkingNaturals' }, { target: 'dealing', reenter: true }],
            },
        },

        checkingNaturals: {
            tags: 'playing',
            always: [{ guard: 'someoneHasBlackjack', target: 'settling' }, { target: 'playerTurn' }],
        },

        playerTurn: {
            tags: 'playing',
            on: {
                HIT: 'playerHitting',
                STAND: 'dealerTurn',
                DOUBLE: { guard: 'canDouble', target: 'doublingDown' },
            },
        },

        playerHitting: {
            tags: 'playing',
            entry: { type: 'deal', params: { to: 'player', faceDown: false } },
            after: {
                deal: [{ guard: 'playerBust', target: 'settling' }, { guard: 'playerHas21', target: 'dealerTurn' }, { target: 'playerTurn' }],
            },
        },

        doublingDown: {
            tags: 'playing',
            entry: ['doubleBet', { type: 'deal', params: { to: 'player', faceDown: false } }],
            after: {
                deal: [{ guard: 'playerBust', target: 'settling' }, { target: 'dealerTurn' }],
            },
        },

        dealerTurn: {
            tags: 'playing',
            initial: 'revealing',
            states: {
                revealing: {
                    entry: 'revealHole',
                    after: { dealer: 'deciding' },
                },
                deciding: {
                    always: [{ guard: 'dealerMustDraw', target: 'drawing' }, { target: '#blackjack.settling' }],
                },
                drawing: {
                    entry: { type: 'deal', params: { to: 'dealer', faceDown: false } },
                    after: { dealer: 'deciding' },
                },
            },
        },

        settling: {
            tags: 'roundOver',
            entry: ['revealHole', 'settleRound'],
            after: {
                result: { guard: 'isBroke', target: 'gameOver' },
            },
            on: {
                NEXT_ROUND: { guard: not('isBroke'), target: 'clearing' },
            },
        },

        clearing: {
            entry: 'clearTable',
            after: {
                clear: [{ guard: 'shoeIsLow', target: 'shuffling' }, { target: 'betting' }],
            },
        },

        gameOver: {
            tags: 'gameOver',
            entry: 'announceBankrupt',
            on: {
                NEW_GAME: { target: 'clearing', actions: 'resetBalance' },
            },
        },
    },
});

/**
 * All of blackjack's behaviour as a state machine:
 *
 *   shuffling → betting ─DEAL→ dealing (4 cards) → checkingNaturals
 *     → playerTurn ─HIT→ playerHitting ─→ playerTurn | settling (bust) | dealerTurn (21)
 *                  ─DOUBLE→ doublingDown → dealerTurn | settling
 *                  ─STAND→ dealerTurn (reveal, draw to 17) → settling
 *     → settling ─NEXT_ROUND→ clearing → betting (or shuffling when the shoe is low)
 *                └ no chips left → gameOver ─NEW_GAME→ clearing
 *
 * It knows nothing about components: the game sends it events and shows what it emits.
 */
export class BlackjackLogic extends GameLogic<typeof blackjackMachine> {
    protected readonly machine = blackjackMachine;
}
