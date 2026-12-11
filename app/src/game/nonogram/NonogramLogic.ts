import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, hint, mark, newGame, solved, undo, type NonogramInput, type Step } from './moves';
import type { NonogramContext, NonogramEmitted, NonogramEvent, NonogramPhase } from './types';

interface Enqueue {
    assign(assigner: () => NonogramContext): void;
    emit(event: NonogramEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as NonogramInput, context: {} as NonogramContext, events: {} as NonogramEvent, emitted: {} as NonogramEmitted, tags: {} as NonogramPhase },
    guards: { won: ({ context }) => solved(context) },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, size: context.size })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        mark: enqueueActions(({ context, event, enqueue }) => event.type === 'MARK' && commit(enqueue, mark(context, event.cells, event.mark))),
        hint: enqueueActions(({ context, enqueue }) => commit(enqueue, hint(context))),
        undo: enqueueActions(({ context, enqueue }) => commit(enqueue, undo(context))),
    },
}).createMachine({
    id: 'nonogram',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: { tags: 'playing', always: { guard: 'won', target: 'won' }, on: { MARK: { actions: 'mark' }, HINT: { actions: 'hint' }, UNDO: { actions: 'undo' } } },
        won: { tags: 'won' },
    },
});

/**
 * „Японски кръстословици“:  playing (MARK squares – filled, crossed, cleared –, HINT, UNDO) → won (the filled
 * squares are the picture). NEW_GAME (any time) → a new puzzle of a level.
 */
export class NonogramLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
