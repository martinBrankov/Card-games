import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { advance, createContext, flap, newGame, type FlappyInput, type Step } from './moves';
import type { FlappyContext, FlappyEmitted, FlappyEvent, FlappyPhase } from './types';

interface Enqueue {
    assign(assigner: () => FlappyContext): void;
    emit(event: FlappyEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as FlappyInput, context: {} as FlappyContext, events: {} as FlappyEvent, emitted: {} as FlappyEmitted, tags: {} as FlappyPhase },
    guards: { over: ({ context }) => context.over },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        flap: enqueueActions(({ context, enqueue }) => commit(enqueue, flap(context))),
        tick: enqueueActions(({ context, event, enqueue }) => event.type === 'TICK' && commit(enqueue, advance(context, event.dt))),
    },
}).createMachine({
    id: 'flappy',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'over', target: 'over' },
            on: { FLAP: { actions: 'flap' }, TICK: { actions: 'tick' } },
        },
        over: { tags: 'over' },
    },
});

/** „Летящо птиче“: playing (FLAP by a tap, TICK every frame) → over (a crash). NEW_GAME (any time) → a new flight. */
export class FlappyLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
