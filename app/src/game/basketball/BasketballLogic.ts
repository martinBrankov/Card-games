import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, newGame, shot, thrown, tick, type BasketballInput, type Step } from './moves';
import type { BasketballContext, BasketballEmitted, BasketballEvent, BasketballPhase } from './types';

interface Enqueue {
    assign(assigner: () => BasketballContext): void;
    emit(event: BasketballEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as BasketballInput, context: {} as BasketballContext, events: {} as BasketballEvent, emitted: {} as BasketballEmitted, tags: {} as BasketballPhase },
    guards: { over: ({ context }) => context.over },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        thrown: enqueueActions(({ context, enqueue }) => commit(enqueue, thrown(context))),
        shot: enqueueActions(({ context, event, enqueue }) => event.type === 'SHOT' && commit(enqueue, shot(context, event.made, event.clean, event.far))),
        tick: enqueueActions(({ context, event, enqueue }) => event.type === 'TICK' && commit(enqueue, tick(context, event.dt))),
    },
}).createMachine({
    id: 'basketball',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'over', target: 'over' },
            on: { THROWN: { actions: 'thrown' }, SHOT: { actions: 'shot' }, TICK: { actions: 'tick' } },
        },
        over: { tags: 'over' },
    },
});

/**
 * „Баскетбол“: playing (THROWN – a ball in the air, SHOT – its result, TICK – the clock) → over (the time is up and
 * the last ball landed). NEW_GAME (any time) → 60 s at a level.
 */
export class BasketballLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
