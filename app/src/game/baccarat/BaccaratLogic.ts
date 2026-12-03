import { assign, emit, enqueueActions, not, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { canDeal, clearTable, createContext, drawCard, isBroke, nextToDraw, placeBet, prepareShoe, resetGame, setBet, setChoice, settleRound, shuffleShoe, type BaccaratInput } from './moves';
import { isValidBet, newShoe, type BetSide } from './rules';
import type { BaccaratContext, BaccaratEmitted, Step } from './types';

export type { BaccaratInput } from './moves';
export type { BaccaratContext, BaccaratEmitted } from './types';

/** What the player can do. */
export type BaccaratEvent =
    | { type: 'SET_BET'; amount: number }
    | { type: 'SET_CHOICE'; side: BetSide }
    | { type: 'DEAL' }
    | { type: 'NEXT_ROUND' }
    | { type: 'NEW_GAME' };

/** State tags the game uses to pick which actions to show. */
export type BaccaratPhase = 'betting' | 'playing' | 'roundOver' | 'gameOver';

/** Applies a rule's step: the new context, and its announcements. */
const apply = (step: Step, enqueue: { assign: (v: () => BaccaratContext) => void; emit: (e: BaccaratEmitted) => void }) => {
    enqueue.assign(() => step.context); // a function, so that `shuffle` in the context is stored, not called
    for (const event of step.events) enqueue.emit(event);
};

const baccaratMachine = setup({
    types: {
        input: {} as BaccaratInput,
        context: {} as BaccaratContext,
        events: {} as BaccaratEvent,
        emitted: {} as BaccaratEmitted,
        tags: {} as BaccaratPhase,
    },

    delays: {
        deal: ({ context }) => context.rules.dealDelay,
        result: ({ context }) => context.rules.resultDelay,
        clear: ({ context }) => context.rules.clearDelay,
    },

    guards: {
        validBet: ({ context, event }) => event.type === 'SET_BET' && isValidBet(event.amount, context.balance, context.rules),
        canDeal: ({ context }) => canDeal(context),
        dealingDone: ({ context }) => nextToDraw(context) === null,
        isBroke: ({ context }) => isBroke(context),
    },

    actions: {
        shuffleShoe: enqueueActions(({ context, enqueue }) => apply(shuffleShoe(context), enqueue)),
        prepareShoe: enqueueActions(({ context, enqueue }) => apply(prepareShoe(context), enqueue)),
        setBet: assign(({ context, event }) => (event.type === 'SET_BET' ? setBet(context, event.amount) : context)),
        setChoice: assign(({ context, event }) => (event.type === 'SET_CHOICE' ? setChoice(context, event.side) : context)),
        placeBet: enqueueActions(({ context, enqueue }) => apply(placeBet(context), enqueue)),
        drawCard: enqueueActions(({ context, enqueue }) => apply(drawCard(context), enqueue)),
        settleRound: enqueueActions(({ context, enqueue }) => apply(settleRound(context), enqueue)),
        clearTable: enqueueActions(({ context, enqueue }) => apply(clearTable(context), enqueue)),
        announceBankrupt: emit({ type: 'bankrupt' }),
        resetGame: enqueueActions(({ context, enqueue }) => apply(resetGame(context), enqueue)),
    },
}).createMachine({
    id: 'baccarat',
    context: ({ input }) => createContext(input, (decks) => newShoe(decks)),
    initial: 'shuffling',
    states: {
        shuffling: {
            entry: 'shuffleShoe',
            always: 'betting',
        },

        betting: {
            tags: 'betting',
            on: {
                SET_BET: { guard: 'validBet', actions: 'setBet' },
                SET_CHOICE: { actions: 'setChoice' },
                DEAL: { guard: 'canDeal', target: 'dealing', actions: ['prepareShoe', 'placeBet'] },
            },
        },

        dealing: {
            tags: 'playing',
            entry: 'drawCard',
            after: {
                deal: [{ guard: 'dealingDone', target: 'settling' }, { target: 'dealing', reenter: true }],
            },
        },

        settling: {
            tags: 'roundOver',
            entry: 'settleRound',
            after: {
                result: { guard: 'isBroke', target: 'gameOver' },
            },
            on: {
                NEXT_ROUND: { guard: not('isBroke'), target: 'clearing' },
            },
        },

        clearing: {
            entry: 'clearTable',
            after: { clear: 'betting' },
        },

        gameOver: {
            tags: 'gameOver',
            entry: 'announceBankrupt',
            on: {
                NEW_GAME: { target: 'newGame' },
            },
        },

        newGame: {
            entry: ['resetGame', 'clearTable', 'shuffleShoe'],
            always: 'betting',
        },
    },
});

/**
 * All of baccarat's behaviour as a state machine:
 *
 *   shuffling → betting ─DEAL (choice + valid bet)→ dealing (P B P B, third cards) → settling
 *     → settling ─NEXT_ROUND→ clearing → betting
 *                └ balance below the minimum → gameOver ─NEW_GAME→ newGame → betting
 *
 * The rules are pure functions in `moves.ts`; this machine only orders them in time.
 */
export class BaccaratLogic extends GameLogic<typeof baccaratMachine> {
    protected readonly machine = baccaratMachine;
}
