import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, hint, move, newGame, nextRoom, reset, undo, walk, type CratesInput, type Step } from './moves';
import type { CratesContext, CratesEmitted, CratesEvent, CratesPhase } from './types';

interface Enqueue {
    assign(assigner: () => CratesContext): void;
    emit(event: CratesEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as CratesInput, context: {} as CratesContext, events: {} as CratesEvent, emitted: {} as CratesEmitted, tags: {} as CratesPhase },
    guards: { won: ({ context }) => context.won },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, index: context.index, count: 0 })),
        newGame: enqueueActions(({ event, enqueue }) => event.type === 'NEW_GAME' && commit(enqueue, newGame(event.level, event.index))),
        next: enqueueActions(({ context, enqueue }) => commit(enqueue, nextRoom(context))),
        move: enqueueActions(({ context, event, enqueue }) => event.type === 'MOVE' && commit(enqueue, move(context, event.dir))),
        walk: enqueueActions(({ context, event, enqueue }) => event.type === 'WALK' && commit(enqueue, walk(context, event.to))),
        hint: enqueueActions(({ context, enqueue }) => commit(enqueue, hint(context))),
        undo: enqueueActions(({ context, enqueue }) => commit(enqueue, undo(context))),
        reset: enqueueActions(({ context, enqueue }) => commit(enqueue, reset(context))),
    },
}).createMachine({
    id: 'crates',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: 'newGame' } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'won', target: 'won' },
            on: { MOVE: { actions: 'move' }, WALK: { actions: 'walk' }, HINT: { actions: 'hint' }, UNDO: { actions: 'undo' }, RESET: { actions: 'reset' } },
        },
        won: { tags: 'won', on: { NEXT: { target: 'playing', actions: 'next' } } },
    },
});

/**
 * „Бутни сандъците“:  playing (MOVE / WALK, HINT, UNDO, RESET) → won (every crate on a goal; NEXT → the next room).
 * NEW_GAME (any time) → a room of a level.
 */
export class CratesLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
