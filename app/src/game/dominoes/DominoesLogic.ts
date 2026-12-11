import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botStep, canMove, createContext, draw, mayPlay, newGame, nextRound, pass, play, startedEvent, type DominoesInput, type Step } from './moves';
import type { DominoesContext, DominoesEmitted, DominoesEvent, DominoesPhase } from './types';

interface Enqueue {
    assign(assigner: () => DominoesContext): void;
    emit(event: DominoesEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as DominoesInput, context: {} as DominoesContext, events: {} as DominoesEvent, emitted: {} as DominoesEmitted, tags: {} as DominoesPhase },
    delays: { botThinks: ({ context }) => context.botDelay },
    guards: {
        matchOver: ({ context }) => context.matchWinner !== null,
        roundOver: ({ context }) => context.roundResult !== null,
        playersTurn: ({ context }) => context.turn === 'player',
        canPlay: ({ context, event }) => event.type === 'PLAY' && mayPlay(context, 'player', event.id, event.end),
        canDraw: ({ context }) => !canMove(context, 'player') && context.boneyard.length > 0,
        mustPass: ({ context }) => !canMove(context, 'player') && context.boneyard.length === 0,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit(startedEvent(context))),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        nextRound: enqueueActions(({ context, enqueue }) => commit(enqueue, nextRound(context))),
        play: enqueueActions(({ context, event, enqueue }) => event.type === 'PLAY' && commit(enqueue, play(context, 'player', event.id, event.end))),
        draw: enqueueActions(({ context, enqueue }) => commit(enqueue, draw(context, 'player'))),
        pass: enqueueActions(({ context, enqueue }) => commit(enqueue, pass(context, 'player'))),
        botStep: enqueueActions(({ context, enqueue }) => commit(enqueue, botStep(context))),
        deny: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'denied' })),
    },
}).createMachine({
    id: 'dominoes',
    context: ({ input }) => createContext(input),
    initial: 'turn',
    entry: 'started',
    on: { NEW_GAME: { target: '.turn', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        turn: {
            always: [{ guard: 'matchOver', target: 'over' }, { guard: 'roundOver', target: 'roundEnd' }, { guard: 'playersTurn', target: 'player' }, { target: 'bot' }],
        },
        player: {
            tags: 'playerTurn',
            on: {
                PLAY: [{ guard: 'canPlay', target: 'turn', actions: 'play' }, { actions: 'deny' }],
                DRAW: { guard: 'canDraw', target: 'turn', actions: 'draw' },
                PASS: { guard: 'mustPass', target: 'turn', actions: 'pass' },
            },
        },
        bot: { tags: 'botTurn', after: { botThinks: { target: 'turn', actions: 'botStep' } } },
        roundEnd: { tags: 'roundOver', on: { NEXT: { target: 'turn', actions: 'nextRound' } } },
        over: { tags: 'over' },
    },
});

/**
 * „Домино“ against Георги:  turn → player (PLAY a tile on an end, or DRAW / PASS without a move) / bot
 * (a step after a moment) → turn … → roundEnd (domino or a blocked line; NEXT deals again) … → over (100
 * points). NEW_GAME (any time) → a new match of a level.
 */
export class DominoesLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
