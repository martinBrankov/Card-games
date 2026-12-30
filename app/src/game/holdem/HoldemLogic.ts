import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { chooseAction } from './bot';
import { act, createContext, gameResult, isLegal, nextStreet, settle, startHand, unfolded } from './moves';
import { DEFAULT_RULES, type HoldemRules } from './rules';
import type { BetAction, HoldemContext, HoldemEmitted, Step } from './types';

export interface HoldemInput {
    rules?: Partial<HoldemRules>;
    /** Random numbers for the shuffle and the bots. Tests pass a seeded one. */
    random?: () => number;
    /** Seats nobody has. */
    empty?: boolean[];
}

/** What the player can do. */
export type HoldemEvent =
    | { type: 'FOLD' }
    | { type: 'CALL' }
    | { type: 'RAISE'; to: number }
    | { type: 'NEXT_HAND' }
    | { type: 'NEW_GAME' };

export type { HoldemContext, HoldemEmitted };

/** State tags the game uses to pick which buttons to show. */
export type HoldemPhase = 'betting' | 'waiting' | 'handOver' | 'gameOver';

/** Applies a pure step: new context, announcements. */
const commit = (enqueue: { assign: (a: () => Partial<HoldemContext>) => void; emit: (e: HoldemEmitted) => void }, step: Step) => {
    // a function, not the object: xstate would call every function property of an object (here `random`)
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
};

const toAction = (event: HoldemEvent): BetAction | null =>
    event.type === 'FOLD' ? { type: 'fold' } : event.type === 'CALL' ? { type: 'call' } : event.type === 'RAISE' ? { type: 'raise', to: event.to } : null;

const holdemMachine = setup({
    types: {
        input: {} as HoldemInput,
        context: {} as HoldemContext,
        events: {} as HoldemEvent,
        emitted: {} as HoldemEmitted,
        tags: {} as HoldemPhase,
    },

    delays: {
        dealPause: ({ context }) => context.rules.dealPause,
        bot: ({ context }) => context.rules.botDelay,
        street: ({ context }) => context.rules.streetDelay,
    },

    guards: {
        uncontested: ({ context }) => unfolded(context).length <= 1,
        someoneToAct: ({ context }) => context.toAct !== null,
        playersTurn: ({ context }) => context.toAct === 0,
        onRiver: ({ context }) => context.street === 'river',
        legalMove: ({ context, event }) => {
            const action = toAction(event);
            return action !== null && isLegal(context, 0, action);
        },
        gameFinished: ({ context }) => gameResult(context) !== null,
    },

    actions: {
        startHand: enqueueActions(({ context, enqueue }) => commit(enqueue, startHand(context))),
        playerActs: enqueueActions(({ context, event, enqueue }) => {
            const action = toAction(event as HoldemEvent);
            if (action) commit(enqueue, act(context, 0, action));
        }),
        botActs: enqueueActions(({ context, enqueue }) => {
            if (context.toAct === null) return;
            commit(enqueue, act(context, context.toAct, chooseAction(context, context.toAct)));
        }),
        nextStreet: enqueueActions(({ context, enqueue }) => commit(enqueue, nextStreet(context))),
        settle: enqueueActions(({ context, enqueue }) => commit(enqueue, settle(context))),
        announceEnd: enqueueActions(({ context, enqueue }) => {
            const result = gameResult(context);
            if (result) enqueue.emit({ type: 'gameOver', won: result === 'won' });
        }),
        clearTable: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'tableCleared' })),
        newGame: enqueueActions(({ context, enqueue }) => {
            const fresh = createContext(context.rules, context.random, context.empty);
            enqueue.assign(() => fresh);
            enqueue.emit({ type: 'newGame', stacks: [...fresh.stacks] });
        }),
    },
}).createMachine({
    id: 'holdem',
    context: ({ input }) => createContext({ ...DEFAULT_RULES, ...input.rules }, input.random ?? Math.random, input.empty),
    initial: 'dealing',
    // a new game can be started from any state
    on: { NEW_GAME: { target: '.dealing', actions: 'newGame' } },
    states: {
        dealing: {
            tags: ['waiting'],
            entry: 'startHand',
            after: { dealPause: 'acting' },
        },
        /** Decides who is next: a seat, the next street, or the end of the hand. */
        acting: {
            tags: ['waiting'],
            always: [
                { guard: 'uncontested', target: 'handOver', actions: 'settle' },
                { guard: 'playersTurn', target: 'playerTurn' },
                { guard: 'someoneToAct', target: 'botTurn' },
                { guard: 'onRiver', target: 'handOver', actions: 'settle' },
                { target: 'street', actions: 'nextStreet' },
            ],
        },
        playerTurn: {
            tags: ['betting'],
            on: {
                FOLD: { guard: 'legalMove', target: 'acting', actions: 'playerActs' },
                CALL: { guard: 'legalMove', target: 'acting', actions: 'playerActs' },
                RAISE: { guard: 'legalMove', target: 'acting', actions: 'playerActs' },
            },
        },
        botTurn: {
            tags: ['waiting'],
            after: { bot: { target: 'acting', actions: 'botActs' } },
        },
        street: {
            tags: ['waiting'],
            after: { street: 'acting' },
        },
        handOver: {
            tags: ['handOver'],
            always: { guard: 'gameFinished', target: 'gameOver', actions: 'announceEnd' },
            on: { NEXT_HAND: { target: 'dealing', actions: 'clearTable' } },
        },
        gameOver: { tags: ['gameOver'] },
    },
});

/** Texas Hold'em for four: the machine, run through `GameLogic`. */
export class HoldemLogic extends GameLogic<typeof holdemMachine> {
    protected readonly machine = holdemMachine;
}
