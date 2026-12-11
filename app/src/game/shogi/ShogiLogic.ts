import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botPlays, createContext, mayMove, move, newGame, type ShogiInput, type Step } from './moves';
import type { ShogiContext, ShogiEmitted, ShogiEvent, ShogiPhase } from './types';

interface Enqueue {
    assign(assigner: () => ShogiContext): void;
    emit(event: ShogiEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as ShogiInput, context: {} as ShogiContext, events: {} as ShogiEvent, emitted: {} as ShogiEmitted, tags: {} as ShogiPhase },
    delays: { botThinks: ({ context }) => context.botDelay },
    guards: {
        over: ({ context }) => context.result !== null,
        playersTurn: ({ context }) => context.turn === 'sente',
        canPlay: ({ context, event }) => event.type === 'MOVE' && mayMove(context, 'sente', event.move),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        play: enqueueActions(({ context, event, enqueue }) => event.type === 'MOVE' && commit(enqueue, move(context, 'sente', event.move))),
        botPlays: enqueueActions(({ context, enqueue }) => commit(enqueue, botPlays(context))),
        deny: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'denied' })),
    },
}).createMachine({
    id: 'shogi',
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
 * „Шоги“ against Георги:  turn → player (sente) ─MOVE (a move or a drop)→ turn → bot (gote, after a
 * moment) → turn … → over (mate, or the ply limit = a draw). NEW_GAME (any time) → a new game.
 */
export class ShogiLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
