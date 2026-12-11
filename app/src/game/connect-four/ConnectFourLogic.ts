import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botPlays, createContext, mayPlay, drop, newGame, type ConnectFourInput, type Step } from './moves';
import type { ConnectFourContext, ConnectFourEmitted, ConnectFourEvent, ConnectFourPhase } from './types';

interface Enqueue {
    assign(assigner: () => ConnectFourContext): void;
    emit(event: ConnectFourEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as ConnectFourInput, context: {} as ConnectFourContext, events: {} as ConnectFourEvent, emitted: {} as ConnectFourEmitted, tags: {} as ConnectFourPhase },
    delays: { botThinks: ({ context }) => context.botDelay },
    guards: {
        over: ({ context }) => context.result !== null,
        playersTurn: ({ context }) => context.turn === 1,
        canPlay: ({ context, event }) => event.type === 'PLAY' && mayPlay(context, event.column),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, first: context.first })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        play: enqueueActions(({ context, enqueue }, p: { column: number }) => commit(enqueue, drop(context, p.column))),
        botPlays: enqueueActions(({ context, enqueue }) => commit(enqueue, botPlays(context))),
    },
}).createMachine({
    id: 'connect-four',
    context: ({ input }) => createContext(input),
    initial: 'turn',
    entry: 'started',
    on: { NEW_GAME: { target: '.turn', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        turn: { always: [{ guard: 'over', target: 'over' }, { guard: 'playersTurn', target: 'player' }, { target: 'bot' }] },
        player: { tags: 'playerTurn', on: { PLAY: { guard: 'canPlay', target: 'turn', actions: { type: 'play', params: ({ event }) => ({ column: event.column }) } } } },
        bot: { tags: 'botTurn', after: { botThinks: { target: 'turn', actions: 'botPlays' } } },
        over: { tags: 'over' },
    },
});

/**
 * „Четири в редица“ against Георги:  turn → player ─PLAY (a column)→ turn → bot (after a moment) → turn …
 * → over (four in a line or a full board). NEW_GAME (any time) → the next game (the other side begins).
 */
export class ConnectFourLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
