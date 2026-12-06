import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botDraws, createContext, drawLine, mayDraw, newGame, type DotsInput, type Step } from './moves';
import type { DotsContext, DotsEmitted, DotsEvent, DotsPhase } from './types';

interface Enqueue {
    assign(assigner: () => DotsContext): void;
    emit(event: DotsEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as DotsInput, context: {} as DotsContext, events: {} as DotsEvent, emitted: {} as DotsEmitted, tags: {} as DotsPhase },
    delays: { botThinks: ({ context }) => context.botDelay },
    guards: {
        over: ({ context }) => context.result !== null,
        playersTurn: ({ context }) => context.turn === 1,
        canDraw: ({ context, event }) => event.type === 'DRAW' && mayDraw(context, event.line),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        draw: enqueueActions(({ context, enqueue }, p: { line: number }) => commit(enqueue, drawLine(context, p.line))),
        botDraws: enqueueActions(({ context, enqueue }) => commit(enqueue, botDraws(context))),
    },
}).createMachine({
    id: 'dots',
    context: ({ input }) => createContext(input),
    initial: 'turn',
    entry: 'started',
    on: { NEW_GAME: { target: '.turn', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        turn: { always: [{ guard: 'over', target: 'over' }, { guard: 'playersTurn', target: 'player' }, { target: 'bot' }] },
        player: { tags: 'playerTurn', on: { DRAW: { guard: 'canDraw', target: 'turn', actions: { type: 'draw', params: ({ event }) => ({ line: event.line }) } } } },
        bot: { tags: 'botTurn', after: { botThinks: { target: 'turn', actions: 'botDraws' } } },
        over: { tags: 'over' },
    },
});

/**
 * „Точки и квадратчета“ against Георги:  turn → player ─DRAW→ turn → bot (a line after a moment) → turn …
 * Closing a box keeps the turn; the last line → over. NEW_GAME (any time) → a new game of a level.
 */
export class DotsLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
