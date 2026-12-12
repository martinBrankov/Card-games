import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, hint, newGame, place, type BlockPuzzleInput, type Step } from './moves';
import type { BlockPuzzleContext, BlockPuzzleEmitted, BlockPuzzleEvent, BlockPuzzlePhase } from './types';

interface Enqueue {
    assign(assigner: () => BlockPuzzleContext): void;
    emit(event: BlockPuzzleEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as BlockPuzzleInput, context: {} as BlockPuzzleContext, events: {} as BlockPuzzleEvent, emitted: {} as BlockPuzzleEmitted, tags: {} as BlockPuzzlePhase },
    guards: { over: ({ context }) => context.over },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        place: enqueueActions(({ context, event, enqueue }) => event.type === 'PLACE' && commit(enqueue, place(context, event.slot, event.cell))),
        hint: enqueueActions(({ context, enqueue }) => commit(enqueue, hint(context))),
    },
}).createMachine({
    id: 'block-puzzle',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'over', target: 'over' },
            on: { PLACE: { actions: 'place' }, HINT: { actions: 'hint' } },
        },
        over: { tags: 'over' },
    },
});

/**
 * „Блоков пъзел 10 × 10“: playing (PLACE lays a piece of the tray, HINT shows a good place) → over (no piece left
 * fits). NEW_GAME (any time) → an empty board of a level.
 */
export class BlockPuzzleLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
