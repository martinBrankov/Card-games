import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { close, createContext, flip, newGame, type PairsInput, type Step } from './moves';
import type { PairsContext, PairsEmitted, PairsEvent, PairsPhase } from './types';

interface Enqueue {
    assign(assigner: () => PairsContext): void;
    emit(event: PairsEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as PairsInput,
        context: {} as PairsContext,
        events: {} as PairsEvent,
        emitted: {} as PairsEmitted,
        tags: {} as PairsPhase,
    },
    guards: {
        finished: ({ context }) => context.finished,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, cols: context.cols, rows: context.rows })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        flip: enqueueActions(({ context, enqueue }, p: { index: number }) => commit(enqueue, flip(context, p.index))),
        close: enqueueActions(({ context, enqueue }) => commit(enqueue, close(context))),
    },
}).createMachine({
    id: 'pairs',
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
                FLIP: { target: 'check', actions: { type: 'flip', params: ({ event }) => ({ index: event.index }) } },
                CLOSE: { actions: 'close' },
            },
        },
        check: { always: [{ guard: 'finished', target: 'won' }, { target: 'playing' }] },
        won: { tags: 'won' },
    },
});

/**
 * „Двойки“ as a state machine:  playing ─FLIP→ check → playing | won (every pair found);
 * CLOSE turns two different cards back; NEW_GAME (any time) → a new deal of a level.
 */
export class PairsLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
