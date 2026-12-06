import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botPlays, createContext, mayPlay, move, newGame, type GomokuInput, type Step } from './moves';
import type { GomokuContext, GomokuEmitted, GomokuEvent, GomokuPhase } from './types';

interface Enqueue {
    assign(assigner: () => GomokuContext): void;
    emit(event: GomokuEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as GomokuInput, context: {} as GomokuContext, events: {} as GomokuEvent, emitted: {} as GomokuEmitted, tags: {} as GomokuPhase },
    delays: { botThinks: ({ context }) => context.botDelay },
    guards: {
        over: ({ context }) => context.result !== null,
        playersTurn: ({ context }) => context.turn === 1,
        canPlay: ({ context, event }) => event.type === 'PLAY' && mayPlay(context, event.cell),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        play: enqueueActions(({ context, enqueue }, p: { cell: number }) => commit(enqueue, move(context, p.cell))),
        botPlays: enqueueActions(({ context, enqueue }) => commit(enqueue, botPlays(context))),
    },
}).createMachine({
    id: 'gomoku',
    context: ({ input }) => createContext(input),
    initial: 'turn',
    entry: 'started',
    on: { NEW_GAME: { target: '.turn', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        turn: { always: [{ guard: 'over', target: 'over' }, { guard: 'playersTurn', target: 'player' }, { target: 'bot' }] },
        player: { tags: 'playerTurn', on: { PLAY: { guard: 'canPlay', target: 'turn', actions: { type: 'play', params: ({ event }) => ({ cell: event.cell }) } } } },
        bot: { tags: 'botTurn', after: { botThinks: { target: 'turn', actions: 'botPlays' } } },
        over: { tags: 'over' },
    },
});

/**
 * „Пет в редица“ against Георги:  turn → player ─PLAY→ turn → bot (after a moment) → turn … → over
 * (five in a line or a full board). NEW_GAME (any time) → a new game of a level.
 */
export class GomokuLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
