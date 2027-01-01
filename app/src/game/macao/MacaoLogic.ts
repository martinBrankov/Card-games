import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { commit } from '../base/step';
import { botStep, createContext, drawCards, passTurn, playCard, startRound, type MacaoInput } from './moves';
import type { MacaoContext, MacaoEmitted, MacaoEvent, MacaoPhase } from './types';

export type { MacaoInput };

const machine = setup({
    types: {
        input: {} as MacaoInput,
        context: {} as MacaoContext,
        events: {} as MacaoEvent,
        emitted: {} as MacaoEmitted,
        tags: {} as MacaoPhase,
    },
    delays: {
        deal: ({ context }) => context.rules.dealDelay,
        bot: ({ context }) => context.rules.botDelay,
        result: ({ context }) => context.rules.resultDelay,
    },
    guards: {
        roundOver: ({ context }) => context.table.winner !== null,
        botsTurn: ({ context }) => context.table.turn !== 'south',
    },
    actions: {
        startRound: enqueueActions(({ context, enqueue }) => commit(enqueue, startRound(context))),
        play: enqueueActions(({ context, event, enqueue }) => event.type === 'PLAY' && commit(enqueue, playCard(context, 'south', event.card, event.choice))),
        draw: enqueueActions(({ context, enqueue }) => commit(enqueue, drawCards(context, 'south'))),
        pass: enqueueActions(({ context, enqueue }) => commit(enqueue, passTurn(context, 'south'))),
        botStep: enqueueActions(({ context, enqueue }) => commit(enqueue, botStep(context))),
    },
}).createMachine({
    id: 'macao',
    context: ({ input }) => createContext(input),
    initial: 'dealing',
    states: {
        dealing: {
            entry: 'startRound',
            after: { deal: 'advancing' },
        },
        advancing: {
            always: [{ guard: 'roundOver', target: 'roundOver' }, { guard: 'botsTurn', target: 'botTurn' }, { target: 'playerTurn' }],
        },
        botTurn: {
            tags: 'playing',
            after: { bot: { target: 'advancing', actions: 'botStep' } },
        },
        playerTurn: {
            tags: 'playing',
            on: {
                PLAY: { target: 'advancing', actions: 'play' },
                DRAW: { target: 'advancing', actions: 'draw' },
                PASS: { target: 'advancing', actions: 'pass' },
            },
        },
        roundOver: {
            tags: 'roundOver',
            on: { NEXT_ROUND: 'dealing' },
        },
    },
});

/**
 * „Макао“ as a state machine:
 *
 *   dealing (5 each) → advancing → playerTurn ─PLAY / DRAW / PASS→ advancing  (a wrong card changes nothing)
 *                                → botTurn (a pause, then its card or a draw) → advancing
 *   somebody out of cards → roundOver ─NEXT_ROUND→ dealing
 */
export class MacaoLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
