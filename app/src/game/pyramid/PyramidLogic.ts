import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, drawCard, hint, newGame, removeCards, undo, type PyramidInput, type Step } from './moves';
import { stuck, won } from './rules';
import type { PyramidContext, PyramidEmitted, PyramidEvent, PyramidPhase } from './types';

interface Enqueue {
    assign(assigner: () => PyramidContext): void;
    emit(event: PyramidEmitted): void;
}

/** Apply a pure Step: new context + its announcements. */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as PyramidInput,
        context: {} as PyramidContext,
        events: {} as PyramidEvent,
        emitted: {} as PyramidEmitted,
        tags: {} as PyramidPhase,
    },
    guards: {
        won: ({ context }) => won(context.table),
        stuck: ({ context }) => stuck(context.table, context.maxPasses),
    },
    actions: {
        dealt: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'dealt' })),
        newGame: enqueueActions(({ context, event, enqueue }) => event.type === 'NEW' && commit(enqueue, newGame(context, event.maxPasses, event.seed))),
        draw: enqueueActions(({ context, enqueue }) => commit(enqueue, drawCard(context))),
        remove: enqueueActions(({ context, event, enqueue }) => event.type === 'REMOVE' && commit(enqueue, removeCards(context, event.spots))),
        undo: enqueueActions(({ context, enqueue }) => commit(enqueue, undo(context))),
        hint: enqueueActions(({ context, enqueue }) => commit(enqueue, hint(context))),
    },
}).createMachine({
    id: 'pyramid',
    context: ({ input }) => createContext(input),
    initial: 'check',
    entry: 'dealt',
    on: {
        NEW: { target: '.check', actions: 'newGame' },
        UNDO: { target: '.check', actions: 'undo' },
    },
    states: {
        check: {
            always: [{ guard: 'won', target: 'won' }, { guard: 'stuck', target: 'stuck' }, { target: 'playing' }],
        },
        playing: {
            tags: 'playing',
            on: {
                DRAW: { target: 'check', actions: 'draw' },
                REMOVE: { target: 'check', actions: 'remove' },
                HINT: { actions: 'hint' },
            },
        },
        stuck: { tags: 'stuck' },
        won: { tags: 'won' },
    },
});

/**
 * „Пирамида“ as a state machine:
 *
 *   check → playing ─DRAW / REMOVE→ check → playing | stuck (nothing to take, the stock done) | won
 *     HINT shows a pair (or the stock); UNDO (anywhere) goes one step back; NEW deals again
 */
export class PyramidLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
