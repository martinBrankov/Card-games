import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botPlays, createContext, mayPlay, move, newGame, type ReversiInput, type Step } from './moves';
import type { ReversiContext, ReversiEmitted, ReversiEvent, ReversiPhase } from './types';

interface Enqueue {
    assign(assigner: () => ReversiContext): void;
    emit(event: ReversiEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as ReversiInput, context: {} as ReversiContext, events: {} as ReversiEvent, emitted: {} as ReversiEmitted, tags: {} as ReversiPhase },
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
    id: 'reversi',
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
 * „Реверси“ against Георги:  turn → player ─PLAY (a legal disc)→ turn → bot (after a moment) → turn …
 * A side without a move passes; neither with a move → over. NEW_GAME (any time) → a new game of a level.
 */
export class ReversiLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
