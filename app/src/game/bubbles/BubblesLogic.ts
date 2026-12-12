import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, newGame, shoot, swap, type BubblesInput, type Step } from './moves';
import type { BubblesContext, BubblesEmitted, BubblesEvent, BubblesPhase } from './types';

interface Enqueue {
    assign(assigner: () => BubblesContext): void;
    emit(event: BubblesEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as BubblesInput, context: {} as BubblesContext, events: {} as BubblesEvent, emitted: {} as BubblesEmitted, tags: {} as BubblesPhase },
    guards: { won: ({ context }) => context.won, over: ({ context }) => context.over },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        shoot: enqueueActions(({ context, event, enqueue }) => event.type === 'SHOOT' && commit(enqueue, shoot(context, event.angle))),
        swap: enqueueActions(({ context, enqueue }) => commit(enqueue, swap(context))),
    },
}).createMachine({
    id: 'bubbles',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: [
                { guard: 'won', target: 'won' },
                { guard: 'over', target: 'over' },
            ],
            on: { SHOOT: { actions: 'shoot' }, SWAP: { actions: 'swap' } },
        },
        won: { tags: 'won' },
        over: { tags: 'over' },
    },
});

/**
 * „Балончета“: playing (SHOOT at an angle, SWAP the two bubbles) → won (the ceiling is empty) or over (a bubble
 * reached the line). NEW_GAME (any time) → a new board of a level.
 */
export class BubblesLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
