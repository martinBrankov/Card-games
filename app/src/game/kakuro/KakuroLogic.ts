import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, erase, hint, newGame, note, outOfMistakes, put, solved, undo, type Step, type KakuroInput } from './moves';
import type { KakuroContext, KakuroEmitted, KakuroEvent, KakuroPhase } from './types';

interface Enqueue {
    assign(assigner: () => KakuroContext): void;
    emit(event: KakuroEmitted): void;
}

/** Apply a pure Step: new context + its announcements. */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as KakuroInput,
        context: {} as KakuroContext,
        events: {} as KakuroEvent,
        emitted: {} as KakuroEmitted,
        tags: {} as KakuroPhase,
    },
    guards: {
        solved: ({ context }) => solved(context),
        lost: ({ context }) => outOfMistakes(context),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, size: context.size })),
        newGame: enqueueActions(({ context, enqueue }, params: { level: string }) => commit(enqueue, newGame(context, params.level))),
        put: enqueueActions(({ context, enqueue }, p: { cell: number; digit: number }) => commit(enqueue, put(context, p.cell, p.digit))),
        note: enqueueActions(({ context, enqueue }, p: { cell: number; digit: number }) => commit(enqueue, note(context, p.cell, p.digit))),
        erase: enqueueActions(({ context, enqueue }, p: { cell: number }) => commit(enqueue, erase(context, p.cell))),
        hint: enqueueActions(({ context, enqueue }, p: { cell: number | null }) => commit(enqueue, hint(context, p.cell))),
        undo: enqueueActions(({ context, enqueue }) => commit(enqueue, undo(context))),
    },
}).createMachine({
    id: 'kakuro',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: {
        NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } },
    },
    states: {
        playing: {
            tags: 'playing',
            on: {
                PUT: { target: 'check', actions: { type: 'put', params: ({ event }) => ({ cell: event.cell, digit: event.digit }) } },
                NOTE: { actions: { type: 'note', params: ({ event }) => ({ cell: event.cell, digit: event.digit }) } },
                ERASE: { actions: { type: 'erase', params: ({ event }) => ({ cell: event.cell }) } },
                HINT: { target: 'check', actions: { type: 'hint', params: ({ event }) => ({ cell: event.cell }) } },
                UNDO: { actions: 'undo' },
            },
        },
        check: {
            always: [{ guard: 'solved', target: 'won' }, { guard: 'lost', target: 'lost' }, { target: 'playing' }],
        },
        won: { tags: 'won' },
        lost: { tags: 'lost' },
    },
});

/**
 * „Какуро“ as a state machine (the same as „Судоку“):
 *
 *   playing ─PUT / HINT→ check → playing | won (every cell right) | lost (too many mistakes)
 *     NOTE, ERASE, UNDO change the board without a check;  NEW_GAME (any time) → a new puzzle of a level
 */
export class KakuroLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
