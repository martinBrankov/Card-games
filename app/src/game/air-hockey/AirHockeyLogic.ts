import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, goal, newGame, type AirHockeyInput, type Step } from './moves';
import type { AirHockeyContext, AirHockeyEmitted, AirHockeyEvent, AirHockeyPhase } from './types';

interface Enqueue {
    assign(assigner: () => AirHockeyContext): void;
    emit(event: AirHockeyEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as AirHockeyInput,
        context: {} as AirHockeyContext,
        events: {} as AirHockeyEvent,
        emitted: {} as AirHockeyEmitted,
        tags: {} as AirHockeyPhase,
    },
    guards: {
        over: ({ context }) => context.winner !== null,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        goal: enqueueActions(({ context, event, enqueue }) => event.type === 'GOAL' && commit(enqueue, goal(context, event.scorer))),
        newGame: enqueueActions(({ event, enqueue }) => event.type === 'NEW_GAME' && commit(enqueue, newGame(event.level))),
    },
}).createMachine({
    id: 'air-hockey',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: {
        NEW_GAME: { target: '.playing', actions: 'newGame' },
    },
    states: {
        playing: { tags: 'playing', on: { GOAL: { target: 'check', actions: 'goal' } } },
        check: { always: [{ guard: 'over', target: 'over' }, { target: 'playing' }] },
        over: { tags: 'over' },
    },
});

/**
 * „Аерохокей“ as a state machine: playing (GOAL from the physics: the score, the conceding side serves)
 * → over at 7; NEW_GAME any time. The puck and the mallets are physics (`rink.ts`).
 */
export class AirHockeyLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
    /** Only the newest place of the finger goes to the server. */
    protected override readonly atOnce = { AIM: 33 };
}
