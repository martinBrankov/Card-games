import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, newGame, rolled, type BowlingInput, type Step } from './moves';
import type { BowlingContext, BowlingEmitted, BowlingEvent, BowlingPhase } from './types';

interface Enqueue {
    assign(assigner: () => BowlingContext): void;
    emit(event: BowlingEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as BowlingInput, context: {} as BowlingContext, events: {} as BowlingEvent, emitted: {} as BowlingEmitted, tags: {} as BowlingPhase },
    guards: { over: ({ context }) => context.over },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        rolled: enqueueActions(({ context, event, enqueue }) => event.type === 'ROLLED' && commit(enqueue, rolled(context, event.down))),
    },
}).createMachine({
    id: 'bowling',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'over', target: 'over' },
            on: { ROLLED: { actions: 'rolled' } },
        },
        over: { tags: 'over' },
    },
});

/**
 * „Боулинг“: playing (ROLLED – the pins down after a roll, from the game's physics) → over (after the tenth frame).
 * NEW_GAME (any time) → frame 1 of a level.
 */
export class BowlingLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
