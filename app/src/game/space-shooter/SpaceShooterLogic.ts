import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { advance, createContext, move, newGame, type SpaceShooterInput, type Step } from './moves';
import type { SpaceShooterContext, SpaceShooterEmitted, SpaceShooterEvent, SpaceShooterPhase } from './types';

interface Enqueue {
    assign(assigner: () => SpaceShooterContext): void;
    emit(event: SpaceShooterEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as SpaceShooterInput, context: {} as SpaceShooterContext, events: {} as SpaceShooterEvent, emitted: {} as SpaceShooterEmitted, tags: {} as SpaceShooterPhase },
    guards: { over: ({ context }) => context.over },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        move: enqueueActions(({ context, event, enqueue }) => event.type === 'MOVE' && commit(enqueue, move(context, event.x))),
        tick: enqueueActions(({ context, event, enqueue }) => event.type === 'TICK' && commit(enqueue, advance(context, event.dt))),
    },
}).createMachine({
    id: 'space-shooter',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'over', target: 'over' },
            on: { MOVE: { actions: 'move' }, TICK: { actions: 'tick' } },
        },
        over: { tags: 'over' },
    },
});

/** „Космически стрелец“: playing (MOVE by the finger, TICK every frame) → over (the last life lost). NEW_GAME (any time) → a new game. */
export class SpaceShooterLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
