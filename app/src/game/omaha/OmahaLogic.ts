import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { chooseAction } from './bot';
import { act, createContext, dealTime, gameResult, isLegal, nextStreet, settle, startHand, unfolded } from './moves';
import { DEFAULT_RULES, type OmahaRules } from './rules';
import type { BetAction, OmahaContext, OmahaEmitted, Step } from './types';

export interface OmahaInput {
    rules?: Partial<OmahaRules>;
    /** Random numbers for the shuffle and the bots. Tests pass a seeded one. */
    random?: () => number;
}

/** What the player can do. */
export type OmahaEvent =
    | { type: 'FOLD' }
    | { type: 'CALL' }
    | { type: 'RAISE'; to: number }
    | { type: 'NEXT_HAND' }
    | { type: 'NEW_GAME' };

export type { OmahaContext, OmahaEmitted };

/** State tags the game uses to pick which buttons to show. */
export type OmahaPhase = 'betting' | 'waiting' | 'handOver' | 'gameOver';

/** Applies a pure step: new context, announcements. */
const commit = (enqueue: { assign: (a: () => Partial<OmahaContext>) => void; emit: (e: OmahaEmitted) => void }, step: Step) => {
    // a function, not the object: xstate would call every function property of an object (here `random`)
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
};

const toAction = (event: OmahaEvent): BetAction | null =>
    event.type === 'FOLD' ? { type: 'fold' } : event.type === 'CALL' ? { type: 'call' } : event.type === 'RAISE' ? { type: 'raise', to: event.to } : null;

const omahaMachine = setup({
    types: {
        input: {} as OmahaInput,
        context: {} as OmahaContext,
        events: {} as OmahaEvent,
        emitted: {} as OmahaEmitted,
        tags: {} as OmahaPhase,
    },

    delays: {
        // the first move waits until every hole card is on screen, not a fixed pause
        dealPause: ({ context }) => dealTime(context),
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
            const action = toAction(event as OmahaEvent);
            if (action) commit(enqueue, act(context, 0, action));
        }),
        botActs: enqueueActions(({ context, enqueue }) => {
            if (context.toAct === null) return;
            const seat = context.toAct;
            const choice = chooseAction(context, seat);
            // every move is checked by the rules, the bots' too: an impossible one becomes a call
            commit(enqueue, act(context, seat, isLegal(context, seat, choice) ? choice : { type: 'call' }));
        }),
        nextStreet: enqueueActions(({ context, enqueue }) => commit(enqueue, nextStreet(context))),
        settle: enqueueActions(({ context, enqueue }) => commit(enqueue, settle(context))),
        announceEnd: enqueueActions(({ context, enqueue }) => {
            const result = gameResult(context);
            if (result) enqueue.emit({ type: 'gameOver', won: result === 'won' });
        }),
        clearTable: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'tableCleared' })),
        newGame: enqueueActions(({ context, enqueue }) => {
            const fresh = createContext(context.rules, context.random);
            enqueue.assign(() => fresh);
            enqueue.emit({ type: 'newGame', stacks: [...fresh.stacks] });
        }),
    },
}).createMachine({
    id: 'omaha',
    context: ({ input }) => createContext({ ...DEFAULT_RULES, ...input.rules }, input.random ?? Math.random),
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

/** Pot-Limit Omaha for three: the machine, run through `GameLogic`. */
export class OmahaLogic extends GameLogic<typeof omahaMachine> {
    protected readonly machine = omahaMachine;
}
