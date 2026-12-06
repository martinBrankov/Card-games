import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, newGame, roll, type LaddersInput, type Step } from './moves';
import type { LaddersContext, LaddersEmitted, LaddersEvent, LaddersPhase } from './types';

interface Enqueue {
    assign(assigner: () => LaddersContext): void;
    emit(event: LaddersEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as LaddersInput, context: {} as LaddersContext, events: {} as LaddersEvent, emitted: {} as LaddersEmitted, tags: {} as LaddersPhase },
    delays: { botThinks: ({ context }) => context.botDelay },
    guards: {
        over: ({ context }) => context.winner !== null,
        playersTurn: ({ context }) => context.turn === 0,
    },
    actions: {
        started: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'started' })),
        newGame: enqueueActions(({ context, enqueue }) => commit(enqueue, newGame(context))),
        roll: enqueueActions(({ context, enqueue }) => commit(enqueue, roll(context))),
    },
}).createMachine({
    id: 'ladders',
    context: ({ input }) => createContext(input),
    initial: 'turn',
    entry: 'started',
    on: { NEW_GAME: { target: '.turn', actions: 'newGame' } },
    states: {
        turn: { always: [{ guard: 'over', target: 'over' }, { guard: 'playersTurn', target: 'player' }, { target: 'bot' }] },
        player: { tags: 'playerTurn', on: { ROLL: { target: 'moving', actions: 'roll' } } },
        bot: { tags: 'botTurn', after: { botThinks: { target: 'moving', actions: 'roll' } } },
        // the game shows the die and the walk, then says DONE
        moving: { tags: 'moving', on: { DONE: 'turn' } },
        over: { tags: 'over' },
    },
});

/**
 * „Змии и стълби“ against Георги:  turn → player ─ROLL→ moving ─DONE (shown)→ turn → bot (after a moment) → moving …
 * A six keeps the turn; exactly 100 wins. NEW_GAME (any time) → both back to the start.
 */
export class LaddersLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
