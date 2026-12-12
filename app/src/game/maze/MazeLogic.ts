import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, move, newMaze, type MazeInput, type Step } from './moves';
import type { MazeContext, MazeEmitted, MazeEvent, MazePhase } from './types';

interface Enqueue {
    assign(assigner: () => MazeContext): void;
    emit(event: MazeEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as MazeInput, context: {} as MazeContext, events: {} as MazeEvent, emitted: {} as MazeEmitted, tags: {} as MazePhase },
    guards: { done: ({ context }) => context.done },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newMaze: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newMaze(context, p.level))),
        move: enqueueActions(({ context, event, enqueue }) => event.type === 'MOVE' && commit(enqueue, move(context, event.cell))),
    },
}).createMachine({
    id: 'maze',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: {
        NEW_GAME: { target: '.playing', actions: { type: 'newMaze', params: ({ event }) => ({ level: event.level }) } },
        NEXT: { target: '.playing', actions: { type: 'newMaze', params: ({ context }) => ({ level: context.level }) } },
    },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'done', target: 'done' },
            on: { MOVE: { actions: 'move' } },
        },
        done: { tags: 'done' },
    },
});

/** „Лабиринт“: playing (MOVE – the finger's cell) → done (the star reached); NEXT → a new maze, NEW_GAME → a maze of another age. */
export class MazeLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
