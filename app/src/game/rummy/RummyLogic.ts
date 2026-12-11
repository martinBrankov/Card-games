import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botStep, canDiscard, canKnock, createContext, discard, draw, knock, resetGame, startHand, type RummyInput, type Step } from './moves';
import type { RummyContext, RummyEmitted, RummyEvent, RummyPhase } from './types';

export type { RummyInput };

interface Enqueue {
    assign(assigner: () => RummyContext): void;
    emit(event: RummyEmitted): void;
}

/** Apply a pure Step: new context + its announcements (through a function: the context holds `shuffle`). */
function commit(enqueue: Enqueue, step: Step | null): void {
    if (!step) return;
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as RummyInput,
        context: {} as RummyContext,
        events: {} as RummyEvent,
        emitted: {} as RummyEmitted,
        tags: {} as RummyPhase,
    },
    delays: {
        deal: ({ context }) => context.rules.dealDelay,
        bot: ({ context }) => context.rules.botDelay,
        result: ({ context }) => context.rules.resultDelay,
    },
    guards: {
        handEnded: ({ context }) => context.result !== null || context.void,
        botsTurn: ({ context }) => context.turn === 'georgi',
        canDraw: ({ context, event }) => event.type === 'DRAW' && context.turn === 'you' && context.step === 'draw' && (event.from === 'stock' ? context.stock : context.discard).length > 0,
        canDiscard: ({ context, event }) => event.type === 'DISCARD' && canDiscard(context, 'you', event.card),
        canKnock: ({ context, event }) => event.type === 'KNOCK' && canKnock(context, 'you', event.card),
        gameOver: ({ context }) => context.winner !== null,
        gameGoes: ({ context }) => context.winner === null,
    },
    actions: {
        startHand: enqueueActions(({ context, enqueue }) => commit(enqueue, startHand(context))),
        draw: enqueueActions(({ context, event, enqueue }) => event.type === 'DRAW' && commit(enqueue, draw(context, 'you', event.from))),
        discard: enqueueActions(({ context, event, enqueue }) => event.type === 'DISCARD' && commit(enqueue, discard(context, 'you', event.card))),
        knock: enqueueActions(({ context, event, enqueue }) => event.type === 'KNOCK' && commit(enqueue, knock(context, 'you', event.card))),
        botStep: enqueueActions(({ context, enqueue }) => commit(enqueue, botStep(context))),
        resetGame: enqueueActions(({ context, enqueue }) => commit(enqueue, resetGame(context))),
    },
}).createMachine({
    id: 'rummy',
    context: ({ input }) => createContext(input),
    initial: 'dealing',
    states: {
        dealing: {
            entry: 'startHand',
            after: { deal: 'advancing' },
        },
        advancing: {
            always: [{ guard: 'handEnded', target: 'settling' }, { guard: 'botsTurn', target: 'botTurn' }, { target: 'playerTurn' }],
        },
        botTurn: {
            tags: 'playing',
            after: { bot: { target: 'advancing', actions: 'botStep' } },
        },
        playerTurn: {
            tags: 'playing',
            on: {
                DRAW: { guard: 'canDraw', target: 'advancing', actions: 'draw' },
                DISCARD: { guard: 'canDiscard', target: 'advancing', actions: 'discard' },
                KNOCK: { guard: 'canKnock', target: 'advancing', actions: 'knock' },
            },
        },
        settling: {
            tags: 'handOver',
            after: { result: { guard: 'gameOver', target: 'gameOver' } },
            on: { NEXT_HAND: { guard: 'gameGoes', target: 'dealing' } },
        },
        gameOver: {
            tags: 'gameOver',
            on: { NEW_GAME: { target: 'dealing', actions: 'resetGame' } },
        },
    },
});

/**
 * „Руми“ (gin rummy) as a state machine:
 *
 *   dealing (10 each, one card up) → advancing → playerTurn ─DRAW→ ─DISCARD / KNOCK→ advancing
 *                                             → botTurn (draw, then throw or knock, a pause each) → advancing
 *   a knock (or the stock down to two) → settling ─NEXT_HAND→ dealing  |  gameOver (100) ─NEW_GAME→ dealing
 */
export class RummyLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
