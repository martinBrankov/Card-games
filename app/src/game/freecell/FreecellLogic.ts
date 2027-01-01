import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { auto, createContext, hint, move, newGame, restart, undo, type FreecellInput, type Step } from './moves';
import { won } from './rules';
import type { FreecellContext, FreecellEmitted, FreecellEvent, FreecellPhase } from './types';

interface Enqueue {
    assign(assigner: () => FreecellContext): void;
    emit(event: FreecellEmitted): void;
}

/** Apply a pure Step: new context + its announcements. */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as FreecellInput,
        context: {} as FreecellContext,
        events: {} as FreecellEvent,
        emitted: {} as FreecellEmitted,
        tags: {} as FreecellPhase,
    },
    guards: {
        won: ({ context }) => won(context.table),
        stuck: ({ context }) => context.stuck,
    },
    actions: {
        dealt: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'dealt' })),
        newGame: enqueueActions(({ context, event, enqueue }) => event.type === 'NEW' && commit(enqueue, newGame(context, event.cells, event.seed))),
        restart: enqueueActions(({ context, enqueue }) => commit(enqueue, restart(context))),
        move: enqueueActions(({ context, event, enqueue }) => event.type === 'MOVE' && commit(enqueue, move(context, { from: event.from, index: event.index, to: event.to }))),
        auto: enqueueActions(({ context, event, enqueue }) => event.type === 'AUTO' && commit(enqueue, auto(context, event.from, event.index))),
        undo: enqueueActions(({ context, enqueue }) => commit(enqueue, undo(context))),
        hint: enqueueActions(({ context, enqueue }) => commit(enqueue, hint(context))),
    },
}).createMachine({
    id: 'freecell',
    context: ({ input }) => createContext(input),
    initial: 'check',
    entry: 'dealt',
    on: {
        NEW: { target: '.check', actions: 'newGame' },
        RESTART: { target: '.check', actions: 'restart' },
        UNDO: { target: '.check', actions: 'undo' },
    },
    states: {
        check: {
            always: [{ guard: 'won', target: 'won' }, { guard: 'stuck', target: 'stuck' }, { target: 'playing' }],
        },
        playing: {
            tags: 'playing',
            on: {
                MOVE: { target: 'check', actions: 'move' },
                AUTO: { target: 'check', actions: 'auto' },
                HINT: { actions: 'hint' },
            },
        },
        /** No way on: „Върни“ or a new deal. */
        stuck: {
            tags: 'stuck',
        },
        won: {
            tags: 'won',
        },
    },
});

/**
 * „Свободна клетка“ as a state machine:
 *
 *   playing ─MOVE / AUTO→ check → playing | stuck | won ─NEW→ playing
 *     HINT shows a move; UNDO (anywhere) goes one step back; NEW deals again (4, 3 or 2 free cells), RESTART the same deal
 */
export class FreecellLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
