import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, newGame, nextVisit, throwDart, type DartsInput, type Step } from './moves';
import type { DartsContext, DartsEmitted, DartsEvent, DartsPhase } from './types';

interface Enqueue {
    assign(assigner: () => DartsContext): void;
    emit(event: DartsEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as DartsInput, context: {} as DartsContext, events: {} as DartsEvent, emitted: {} as DartsEmitted, tags: {} as DartsPhase },
    guards: { won: ({ context }) => context.won },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        throw: enqueueActions(({ context, event, enqueue }) => event.type === 'THROW' && commit(enqueue, throwDart(context, event.x, event.y))),
        next: enqueueActions(({ context, enqueue }) => commit(enqueue, nextVisit(context))),
    },
}).createMachine({
    id: 'darts',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'won', target: 'won' },
            on: { THROW: { actions: 'throw' }, NEXT: { actions: 'next' } },
        },
        won: { tags: 'won' },
    },
});

/**
 * „Дартс“: playing (THROW a dart at a point, NEXT clears a finished visit) → won (the score reached zero the
 * right way). NEW_GAME (any time) → 301 / 501 of a level.
 */
export class DartsLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
