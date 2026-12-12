import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { advance, cast, createContext, newGame, strike, type FishingInput, type Step } from './moves';
import type { FishingContext, FishingEmitted, FishingEvent, FishingPhase } from './types';

interface Enqueue {
    assign(assigner: () => FishingContext): void;
    emit(event: FishingEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as FishingInput, context: {} as FishingContext, events: {} as FishingEvent, emitted: {} as FishingEmitted, tags: {} as FishingPhase },
    guards: { over: ({ context }) => context.over },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        cast: enqueueActions(({ context, event, enqueue }) => event.type === 'CAST' && commit(enqueue, cast(context, event.x, event.y))),
        strike: enqueueActions(({ context, enqueue }) => commit(enqueue, strike(context))),
        tick: enqueueActions(({ context, event, enqueue }) => event.type === 'TICK' && commit(enqueue, advance(context, event.dt, event.holding))),
    },
}).createMachine({
    id: 'fishing',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'over', target: 'over' },
            on: { CAST: { actions: 'cast' }, STRIKE: { actions: 'strike' }, TICK: { actions: 'tick' } },
        },
        over: { tags: 'over' },
    },
});

/**
 * „Риболов“: playing (CAST the hook, STRIKE at a bite, TICK every frame with whether the finger holds) → over (two
 * minutes). NEW_GAME (any time) → a fresh lake at a level.
 */
export class FishingLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
