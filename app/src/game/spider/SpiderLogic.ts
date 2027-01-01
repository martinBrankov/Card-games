import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { auto, createContext, dealCards, hint, move, newGame, undo, type SpiderInput, type Step } from './moves';
import { won } from './rules';
import type { SpiderContext, SpiderEmitted, SpiderEvent, SpiderPhase } from './types';

interface Enqueue {
    assign(assigner: () => SpiderContext): void;
    emit(event: SpiderEmitted): void;
}

/** Apply a pure Step: new context + its announcements. */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as SpiderInput,
        context: {} as SpiderContext,
        events: {} as SpiderEvent,
        emitted: {} as SpiderEmitted,
        tags: {} as SpiderPhase,
    },
    guards: {
        won: ({ context }) => won(context.table),
        stuck: ({ context }) => context.stuck,
    },
    actions: {
        dealt: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'dealt' })),
        newGame: enqueueActions(({ context, event, enqueue }) => event.type === 'NEW' && commit(enqueue, newGame(context, event.suits, event.seed))),
        deal: enqueueActions(({ context, enqueue }) => commit(enqueue, dealCards(context))),
        move: enqueueActions(({ context, event, enqueue }) => event.type === 'MOVE' && commit(enqueue, move(context, { from: event.from, index: event.index, to: event.to }))),
        auto: enqueueActions(({ context, event, enqueue }) => event.type === 'AUTO' && commit(enqueue, auto(context, event.from, event.index))),
        undo: enqueueActions(({ context, enqueue }) => commit(enqueue, undo(context))),
        hint: enqueueActions(({ context, enqueue }) => commit(enqueue, hint(context))),
    },
}).createMachine({
    id: 'spider',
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
                DEAL: { target: 'check', actions: 'deal' },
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
 * „Паяк“ as a state machine:
 *
 *   playing ─DEAL / MOVE / AUTO→ check → playing | stuck | won ─NEW→ playing
 *     HINT shows a move; UNDO (anywhere) goes one step back; NEW deals again (one, two or four suits)
 */
export class SpiderLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
