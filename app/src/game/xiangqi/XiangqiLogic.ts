import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botPlays, createContext, mayMove, move, newGame, type XiangqiInput, type Step } from './moves';
import type { XiangqiContext, XiangqiEmitted, XiangqiEvent, XiangqiPhase } from './types';

interface Enqueue {
    assign(assigner: () => XiangqiContext): void;
    emit(event: XiangqiEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as XiangqiInput, context: {} as XiangqiContext, events: {} as XiangqiEvent, emitted: {} as XiangqiEmitted, tags: {} as XiangqiPhase },
    delays: { botThinks: ({ context }) => context.botDelay },
    guards: {
        over: ({ context }) => context.result !== null,
        playersTurn: ({ context }) => context.turn === 'red',
        canPlay: ({ context, event }) => event.type === 'MOVE' && mayMove(context, 'red', event.from, event.to),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        play: enqueueActions(({ context, event, enqueue }) => event.type === 'MOVE' && commit(enqueue, move(context, 'red', event.from, event.to))),
        botPlays: enqueueActions(({ context, enqueue }) => commit(enqueue, botPlays(context))),
        deny: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'denied' })),
    },
}).createMachine({
    id: 'xiangqi',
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
 * „Китайски шах“ against Георги:  turn → player (red) ─MOVE→ turn → bot (black, after a moment) → turn …
 * → over (no legal move = lost, or the ply limits = a draw). NEW_GAME (any time) → a new game.
 */
export class XiangqiLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
