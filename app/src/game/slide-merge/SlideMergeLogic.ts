import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, newGame, swipe, type SlideMergeInput, type Step } from './moves';
import type { Direction } from './rules';
import type { SlideMergeContext, SlideMergeEmitted, SlideMergeEvent, SlideMergePhase } from './types';

interface Enqueue {
    assign(assigner: () => SlideMergeContext): void;
    emit(event: SlideMergeEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as SlideMergeInput,
        context: {} as SlideMergeContext,
        events: {} as SlideMergeEvent,
        emitted: {} as SlideMergeEmitted,
        tags: {} as SlideMergePhase,
    },
    guards: {
        over: ({ context }) => context.over,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, size: context.size, goal: context.goal, tiles: context.tiles })),
        newGame: enqueueActions(({ enqueue }, p: { level: string; best: number }) => commit(enqueue, newGame(p.level, p.best))),
        swipe: enqueueActions(({ context, enqueue }, p: { direction: Direction }) => commit(enqueue, swipe(context, p.direction))),
    },
}).createMachine({
    id: 'slide-merge',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: {
        NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level, best: event.best }) } },
    },
    states: {
        playing: {
            tags: 'playing',
            on: { SWIPE: { target: 'check', actions: { type: 'swipe', params: ({ event }) => ({ direction: event.direction }) } } },
        },
        check: { always: [{ guard: 'over', target: 'over' }, { target: 'playing' }] },
        over: { tags: 'over' },
    },
});

/**
 * „Плъзни и слей“ as a state machine:  playing ─SWIPE→ check → playing | over (no swipe can move);
 * NEW_GAME (any time) → a new board of a level. Reaching the goal is only an event: the game goes on.
 */
export class SlideMergeLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
