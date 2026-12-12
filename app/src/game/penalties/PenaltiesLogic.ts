import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, dive, newGame, next, shoot, type PenaltiesInput, type Step } from './moves';
import type { PenaltiesContext, PenaltiesEmitted, PenaltiesEvent, PenaltiesPhase } from './types';

interface Enqueue {
    assign(assigner: () => PenaltiesContext): void;
    emit(event: PenaltiesEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as PenaltiesInput, context: {} as PenaltiesContext, events: {} as PenaltiesEvent, emitted: {} as PenaltiesEmitted, tags: {} as PenaltiesPhase },
    guards: { won: ({ context }) => context.winner === 'player', lost: ({ context }) => context.winner === 'bot' },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        shoot: enqueueActions(({ context, event, enqueue }) => event.type === 'SHOOT' && commit(enqueue, shoot(context, event.x, event.y, event.power))),
        dive: enqueueActions(({ context, event, enqueue }) => event.type === 'DIVE' && commit(enqueue, dive(context, event.x, event.y, event.start))),
        noDive: enqueueActions(({ context, enqueue }) => commit(enqueue, dive(context, null, null, 0))),
        next: enqueueActions(({ context, enqueue }) => commit(enqueue, next(context))),
    },
}).createMachine({
    id: 'penalties',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: [
                { guard: 'won', target: 'won' },
                { guard: 'lost', target: 'lost' },
            ],
            on: { SHOOT: { actions: 'shoot' }, DIVE: { actions: 'dive' }, NO_DIVE: { actions: 'noDive' }, NEXT: { actions: 'next' } },
        },
        won: { tags: 'won' },
        lost: { tags: 'lost' },
    },
});

/**
 * „Дузпи“: playing (SHOOT the player's kick, DIVE / NO_DIVE when he keeps, NEXT the other turn) → won / lost (the
 * shoot-out decided). NEW_GAME (any time) → 0 : 0 at a level.
 */
export class PenaltiesLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
