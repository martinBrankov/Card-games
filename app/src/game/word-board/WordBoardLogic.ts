import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botPlays, createContext, exchange, newGame, pass, play, type WordBoardInput, type Step } from './moves';
import type { WordBoardContext, WordBoardEmitted, WordBoardEvent, WordBoardPhase } from './types';

interface Enqueue {
    assign(assigner: () => WordBoardContext): void;
    emit(event: WordBoardEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as WordBoardInput, context: {} as WordBoardContext, events: {} as WordBoardEvent, emitted: {} as WordBoardEmitted, tags: {} as WordBoardPhase },
    delays: { botThinks: ({ context }) => context.botDelay },
    guards: {
        over: ({ context }) => context.result !== null,
        playersTurn: ({ context }) => context.turn === 'player',
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        play: enqueueActions(({ context, event, enqueue }) => event.type === 'PLAY' && commit(enqueue, play(context, 'player', event.placements, event.force))),
        exchange: enqueueActions(({ context, enqueue }) => commit(enqueue, exchange(context, 'player'))),
        pass: enqueueActions(({ context, enqueue }) => commit(enqueue, pass(context, 'player'))),
        botPlays: enqueueActions(({ context, enqueue }) => commit(enqueue, botPlays(context))),
    },
}).createMachine({
    id: 'word-board',
    context: ({ input }) => createContext(input),
    initial: 'turn',
    entry: 'started',
    on: { NEW_GAME: { target: '.turn', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        turn: { always: [{ guard: 'over', target: 'over' }, { guard: 'playersTurn', target: 'player' }, { target: 'bot' }] },
        player: { tags: 'playerTurn', on: { PLAY: { target: 'turn', actions: 'play' }, EXCHANGE: { target: 'turn', actions: 'exchange' }, PASS: { target: 'turn', actions: 'pass' } } },
        bot: { tags: 'botTurn', after: { botThinks: { target: 'turn', actions: 'botPlays' } } },
        over: { tags: 'over' },
    },
});

/**
 * „Думи на дъска“ against Георги:  turn → player (PLAY tiles – refused ones stay his turn –, EXCHANGE, PASS)
 * → turn → bot (after a moment) → turn … → over (a rack emptied with the bag, or four scoreless turns).
 * NEW_GAME (any time) → a new game.
 */
export class WordBoardLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
