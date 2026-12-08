import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, drop, newRound, type ShapesInput, type Step } from './moves';
import type { ShapesContext, ShapesEmitted, ShapesEvent, ShapesPhase } from './types';

interface Enqueue {
    assign(assigner: () => ShapesContext): void;
    emit(event: ShapesEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as ShapesInput,
        context: {} as ShapesContext,
        events: {} as ShapesEvent,
        emitted: {} as ShapesEmitted,
        tags: {} as ShapesPhase,
    },
    guards: {
        done: ({ context }) => context.done,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, slots: context.slots, pieces: context.pieces, hint: context.hint })),
        newRound: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newRound(context, p.level))),
        drop: enqueueActions(({ context, enqueue }, p: { piece: number; slot: number | null }) => commit(enqueue, drop(context, p.piece, p.slot))),
    },
}).createMachine({
    id: 'shapes',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: {
        NEW_GAME: { target: '.playing', actions: { type: 'newRound', params: ({ event }) => ({ level: event.level }) } },
        NEXT: { target: '.playing', actions: { type: 'newRound', params: ({ context }) => ({ level: context.level }) } },
    },
    states: {
        playing: {
            tags: 'playing',
            on: { DROP: { target: 'check', actions: { type: 'drop', params: ({ event }) => ({ piece: event.piece, slot: event.slot }) } } },
        },
        check: { always: [{ guard: 'done', target: 'done' }, { target: 'playing' }] },
        done: { tags: 'done' },
    },
});

/**
 * „Форми“ as a state machine:  playing ─DROP→ check → playing | done (every piece in its hole);
 * NEXT → a new board of the same level, NEW_GAME → a board of another level.
 */
export class ShapesLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
