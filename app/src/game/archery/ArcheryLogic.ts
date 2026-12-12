import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, newGame, next, shoot, type ArcheryInput, type Step } from './moves';
import type { ArcheryContext, ArcheryEmitted, ArcheryEvent, ArcheryPhase } from './types';

interface Enqueue {
    assign(assigner: () => ArcheryContext): void;
    emit(event: ArcheryEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as ArcheryInput, context: {} as ArcheryContext, events: {} as ArcheryEvent, emitted: {} as ArcheryEmitted, tags: {} as ArcheryPhase },
    guards: { over: ({ context }) => context.over },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        shoot: enqueueActions(({ context, event, enqueue }) => event.type === 'SHOOT' && commit(enqueue, shoot(context, event.x, event.y, event.draw))),
        next: enqueueActions(({ context, enqueue }) => commit(enqueue, next(context))),
    },
}).createMachine({
    id: 'archery',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'over', target: 'over' },
            on: { SHOOT: { actions: 'shoot' }, NEXT: { actions: 'next' } },
        },
        over: { tags: 'over' },
    },
});

/**
 * „Стрелба с лък“: playing (SHOOT an arrow at a point with a draw, NEXT clears a shot end) → over (six ends). NEW_GAME
 * (any time) → a new round at a level's distance.
 */
export class ArcheryLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
