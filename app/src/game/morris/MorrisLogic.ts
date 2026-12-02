import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { agreeDraw, botAcceptsDraw, botMoves, canStep, createContext, newGame, playerRemoves, playerSteps, playersTurn, removablePoints, resign, type MorrisInput, type Step } from './moves';
import type { MorrisContext, MorrisEmitted, MorrisEvent, MorrisPhase } from './types';

interface Enqueue {
    assign(assigner: () => MorrisContext): void;
    emit(event: MorrisEmitted): void;
}

/** Apply a pure Step: new context + its announcements. */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as MorrisInput,
        context: {} as MorrisContext,
        events: {} as MorrisEvent,
        emitted: {} as MorrisEmitted,
        tags: {} as MorrisPhase,
    },

    delays: {
        botThinks: ({ context }) => context.rules.botDelay,
    },

    guards: {
        over: ({ context }) => context.result !== null,
        playersTurn: ({ context }) => playersTurn(context),
        pending: ({ context }) => context.pending !== null,
        playerMayStep: ({ context, event }) => event.type === 'MOVE' && canStep(context, event.from, event.to),
        playerMayRemove: ({ context, event }) => event.type === 'REMOVE' && removablePoints(context).includes(event.at),
        botAcceptsDraw: ({ context }) => botAcceptsDraw(context),
    },

    actions: {
        newGame: enqueueActions(({ context, enqueue }) => commit(enqueue, newGame(context))),
        playerSteps: enqueueActions(({ context, enqueue }, params: { from: number | null; to: number }) => commit(enqueue, playerSteps(context, params.from, params.to))),
        playerRemoves: enqueueActions(({ context, enqueue }, params: { at: number }) => commit(enqueue, playerRemoves(context, params.at))),
        botMoves: enqueueActions(({ context, enqueue }) => commit(enqueue, botMoves(context))),
        resign: enqueueActions(({ context, enqueue }) => commit(enqueue, resign(context))),
        agreeDraw: enqueueActions(({ context, enqueue }) => commit(enqueue, agreeDraw(context))),
        declineDraw: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'drawDeclined' })),
    },
}).createMachine({
    id: 'morris',
    context: ({ input }) => createContext(input),
    initial: 'starting',
    states: {
        starting: {
            entry: 'newGame',
            always: 'playing',
        },

        playing: {
            initial: 'next',
            on: {
                RESIGN: { target: 'over', actions: 'resign' },
                OFFER_DRAW: [{ guard: 'botAcceptsDraw', target: 'over', actions: 'agreeDraw' }, { actions: 'declineDraw' }],
            },
            states: {
                next: {
                    always: [{ guard: 'over', target: '#morris.over' }, { guard: 'playersTurn', target: 'playerTurn' }, { target: 'botTurn' }],
                },
                playerTurn: {
                    tags: 'playerTurn',
                    on: { MOVE: { guard: 'playerMayStep', target: 'afterStep', actions: { type: 'playerSteps', params: ({ event }) => ({ from: event.from, to: event.to }) } } },
                },
                afterStep: {
                    always: [{ guard: 'pending', target: 'playerRemove' }, { target: 'next' }],
                },
                playerRemove: {
                    tags: 'playerRemove',
                    on: { REMOVE: { guard: 'playerMayRemove', target: 'next', actions: { type: 'playerRemoves', params: ({ event }) => ({ at: event.at }) } } },
                },
                botTurn: {
                    tags: 'botTurn',
                    after: { botThinks: { target: 'next', actions: 'botMoves' } },
                },
            },
        },

        over: {
            tags: 'over',
            on: { NEW_GAME: 'starting' },
        },
    },
});

/**
 * „Дама“ (nine men's morris) against the bot, as a state machine:
 *
 *   starting → playing: next → playerTurn (MOVE: place or move) → a mill? playerRemove (REMOVE) → next
 *                                | botTurn (place / move + take in one go) → next …
 *     (RESIGN / OFFER_DRAW any time while playing; the bot takes a draw when it is not ahead)
 *   → over (fewer than 3 pieces, blocked, threefold repetition, 50 moves without taking, resignation,
 *     agreed draw) ─NEW_GAME→ starting
 */
export class MorrisLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
