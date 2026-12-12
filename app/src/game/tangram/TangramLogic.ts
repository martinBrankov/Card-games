import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, hint, move, newGame, reset, turn, type Step, type TangramInput } from './moves';
import type { TangramContext, TangramEmitted, TangramEvent, TangramPhase } from './types';

interface Enqueue {
    assign(assigner: () => TangramContext): void;
    emit(event: TangramEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as TangramInput, context: {} as TangramContext, events: {} as TangramEvent, emitted: {} as TangramEmitted, tags: {} as TangramPhase },
    guards: { won: ({ context }) => context.won },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        move: enqueueActions(({ context, event, enqueue }) => event.type === 'MOVE' && commit(enqueue, move(context, event.piece, event.dx, event.dy))),
        turn: enqueueActions(({ context, event, enqueue }) => event.type === 'TURN' && commit(enqueue, turn(context, event.piece))),
        hint: enqueueActions(({ context, enqueue }) => commit(enqueue, hint(context))),
        reset: enqueueActions(({ context, enqueue }) => commit(enqueue, reset(context))),
    },
}).createMachine({
    id: 'tangram',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'won', target: 'won' },
            on: { MOVE: { actions: 'move' }, TURN: { actions: 'turn' }, HINT: { actions: 'hint' }, RESET: { actions: 'reset' } },
        },
        won: { tags: 'won' },
    },
});

/**
 * „Танграм“: playing (MOVE lands a piece on the lattice, TURN turns it, HINT lays one, RESET) → won (the pieces
 * cover the figure exactly). NEW_GAME (any time) → a new figure of a level.
 */
export class TangramLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
