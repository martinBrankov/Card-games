import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botPlays, createContext, mayMove, move, newGame, type HalmaInput, type Step } from './moves';
import type { HalmaContext, HalmaEmitted, HalmaEvent, HalmaPhase } from './types';

interface Enqueue {
    assign(assigner: () => HalmaContext): void;
    emit(event: HalmaEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as HalmaInput, context: {} as HalmaContext, events: {} as HalmaEvent, emitted: {} as HalmaEmitted, tags: {} as HalmaPhase },
    delays: { botThinks: ({ context }) => context.botDelay },
    guards: {
        over: ({ context }) => context.result !== null,
        playersTurn: ({ context }) => context.turn === 'player',
        canPlay: ({ context, event }) => event.type === 'MOVE' && mayMove(context, 'player', event.from, event.to),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, first: context.first })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        play: enqueueActions(({ context, event, enqueue }) => event.type === 'MOVE' && commit(enqueue, move(context, 'player', event.from, event.to))),
        botPlays: enqueueActions(({ context, enqueue }) => commit(enqueue, botPlays(context))),
        deny: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'denied' })),
    },
}).createMachine({
    id: 'halma',
    context: ({ input }) => createContext(input),
    initial: 'turn',
    entry: 'started',
    on: { NEW_GAME: { target: '.turn', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        turn: { always: [{ guard: 'over', target: 'over' }, { guard: 'playersTurn', target: 'player' }, { target: 'bot' }] },
        player: { tags: 'playerTurn', on: { MOVE: [{ guard: 'canPlay', target: 'turn', actions: 'play' }, { actions: 'deny' }] } },
        bot: { tags: 'botTurn', after: { botThinks: { target: 'turn', actions: 'botPlays' } } },
        over: { tags: 'over' },
    },
});

/**
 * „Китайска дама“ against Георги:  turn → player ─MOVE (a marble, a step or jumps)→ turn → bot (after a
 * moment) → turn … → over (a full target point, or the move limit). NEW_GAME (any time) → the next game
 * (the other side begins).
 */
export class HalmaLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
