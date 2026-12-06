import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, move, newGame, solved, type FifteenInput, type Step } from './moves';
import type { FifteenContext, FifteenEmitted, FifteenEvent, FifteenPhase } from './types';

interface Enqueue {
    assign(assigner: () => FifteenContext): void;
    emit(event: FifteenEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as FifteenInput,
        context: {} as FifteenContext,
        events: {} as FifteenEvent,
        emitted: {} as FifteenEmitted,
        tags: {} as FifteenPhase,
    },
    guards: {
        solved: ({ context }) => solved(context),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, size: context.size, tiles: context.tiles })),
        newGame: enqueueActions(({ enqueue }, p: { level: string }) => commit(enqueue, newGame(p.level))),
        slide: enqueueActions(({ context, enqueue }, p: { place: number }) => commit(enqueue, move(context, p.place))),
    },
}).createMachine({
    id: 'fifteen',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: {
        NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } },
    },
    states: {
        playing: {
            tags: 'playing',
            on: { SLIDE: { target: 'check', actions: { type: 'slide', params: ({ event }) => ({ place: event.place }) } } },
        },
        check: { always: [{ guard: 'solved', target: 'won' }, { target: 'playing' }] },
        won: { tags: 'won' },
    },
});

/**
 * „Пъзел 15“ as a state machine:  playing ─SLIDE→ check → playing | won (every tile in order);
 * NEW_GAME (any time) → a new mixed board of a size.
 */
export class FifteenLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
