import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, flag, lost, newGame, reveal, won, type MinesInput, type Step } from './moves';
import type { MinesContext, MinesEmitted, MinesEvent, MinesPhase } from './types';

interface Enqueue {
    assign(assigner: () => MinesContext): void;
    emit(event: MinesEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as MinesInput,
        context: {} as MinesContext,
        events: {} as MinesEvent,
        emitted: {} as MinesEmitted,
        tags: {} as MinesPhase,
    },
    guards: {
        won: ({ context }) => won(context),
        lost: ({ context }) => lost(context),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, rows: context.rows, cols: context.cols, mines: context.mines })),
        newGame: enqueueActions(({ enqueue }, p: { level: string }) => commit(enqueue, newGame(p.level))),
        reveal: enqueueActions(({ context, enqueue }, p: { cell: number }) => commit(enqueue, reveal(context, p.cell))),
        flag: enqueueActions(({ context, enqueue }, p: { cell: number }) => commit(enqueue, flag(context, p.cell))),
    },
}).createMachine({
    id: 'minesweeper',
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
                REVEAL: { target: 'check', actions: { type: 'reveal', params: ({ event }) => ({ cell: event.cell }) } },
                FLAG: { actions: { type: 'flag', params: ({ event }) => ({ cell: event.cell }) } },
            },
        },
        check: {
            always: [{ guard: 'lost', target: 'lost' }, { guard: 'won', target: 'won' }, { target: 'playing' }],
        },
        won: { tags: 'won' },
        lost: { tags: 'lost' },
    },
});

/**
 * „Миночистач“ as a state machine:
 *
 *   playing ─REVEAL→ check → playing | lost (a mine) | won (every safe cell open);  FLAG while playing
 *   NEW_GAME (any time) → a new field of a level (mines are laid at the first REVEAL)
 */
export class MinesLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
