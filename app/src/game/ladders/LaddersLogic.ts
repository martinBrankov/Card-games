import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, landing, movePawn, newGame, roll, throwDie, type LaddersInput, type Step } from './moves';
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
        correctSquare: ({ context, event }) => event.type === 'MOVE' && event.square === landing(context),
        over: ({ context }) => context.winner !== null,
        playersTurn: ({ context }) => context.turn === 0,
    },
    actions: {
        started: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'started' })),
        newGame: enqueueActions(({ context, enqueue }) => commit(enqueue, newGame(context))),
        throwDie: enqueueActions(({ context, enqueue }) => commit(enqueue, throwDie(context))),
        move: enqueueActions(({ context, enqueue }) => commit(enqueue, movePawn(context))),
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
        player: { tags: 'playerTurn', on: { ROLL: { target: 'choosing', actions: 'throwDie' } } },
        choosing: { tags: 'choosing', on: { MOVE: { guard: 'correctSquare', target: 'moving', actions: 'move' } } },
        // Opponent's view of a human choice. A bot taking over finishes the same roll.
        waiting: { tags: 'waiting', after: { botThinks: { target: 'moving', actions: 'move' } } },
        bot: { tags: 'botTurn', after: { botThinks: { target: 'moving', actions: 'roll' } } },
        // the game shows the die and the walk, then says DONE
        moving: { tags: 'moving', on: { DONE: 'turn' } },
        over: { tags: 'over' },
    },
});

/**
 * „Змии и стълби“ against Георги:  turn → player ─ROLL→ choosing ─MOVE→ moving ─DONE (shown)→ turn → bot (after a moment) → moving …
 * A six keeps the turn; exactly 100 wins. NEW_GAME (any time) → both back to the start.
 */
export class LaddersLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
