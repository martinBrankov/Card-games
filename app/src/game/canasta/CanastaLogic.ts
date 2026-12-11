import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { add, botDraw, botPlay, createContext, drawFromStock, meld, resetGame, scoreHand, startHand, takeThePile, throwCard, type CanastaInput, type Step } from './moves';
import type { CanastaContext, CanastaEmitted, CanastaEvent, CanastaPhase } from './types';

export type { CanastaInput };

interface Enqueue {
    assign(assigner: () => CanastaContext): void;
    emit(event: CanastaEmitted): void;
}

/** Apply a pure Step: new context + its announcements (through a function: the context holds `shuffle`). */
function commit(enqueue: Enqueue, step: Step | null): void {
    if (!step) return;
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as CanastaInput,
        context: {} as CanastaContext,
        events: {} as CanastaEvent,
        emitted: {} as CanastaEmitted,
        tags: {} as CanastaPhase,
    },
    delays: {
        deal: ({ context }) => context.rules.dealDelay,
        bot: ({ context }) => context.rules.botDelay,
        result: ({ context }) => context.rules.resultDelay,
    },
    guards: {
        handOver: ({ context }) => context.table.out !== null || context.table.ended,
        botsTurn: ({ context }) => context.table.turn === 'georgi',
        drawing: ({ context }) => context.table.step === 'draw',
        mineToDraw: ({ context }) => context.table.turn === 'you' && context.table.step === 'draw',
        mineToPlay: ({ context }) => context.table.turn === 'you' && context.table.step === 'play',
        gameOver: ({ context }) => context.winner !== null,
        gameGoes: ({ context }) => context.winner === null,
    },
    actions: {
        startHand: enqueueActions(({ context, enqueue }) => commit(enqueue, startHand(context))),
        drawStock: enqueueActions(({ context, enqueue }) => commit(enqueue, drawFromStock(context))),
        takePile: enqueueActions(({ context, enqueue }) => commit(enqueue, takeThePile(context))),
        meld: enqueueActions(({ context, event, enqueue }) => event.type === 'MELD' && commit(enqueue, meld(context, event.ids))),
        add: enqueueActions(({ context, event, enqueue }) => event.type === 'ADD' && commit(enqueue, add(context, event.rank, event.ids))),
        discard: enqueueActions(({ context, event, enqueue }) => event.type === 'DISCARD' && commit(enqueue, throwCard(context, event.id))),
        botDraw: enqueueActions(({ context, enqueue }) => commit(enqueue, botDraw(context))),
        botPlay: enqueueActions(({ context, enqueue }) => commit(enqueue, botPlay(context))),
        scoreHand: enqueueActions(({ context, enqueue }) => commit(enqueue, scoreHand(context))),
        resetGame: enqueueActions(({ context, enqueue }) => commit(enqueue, resetGame(context))),
    },
}).createMachine({
    id: 'canasta',
    context: ({ input }) => createContext(input),
    initial: 'dealing',
    states: {
        dealing: {
            entry: 'startHand',
            after: { deal: 'advancing' },
        },
        advancing: {
            always: [
                { guard: 'handOver', target: 'settling' },
                { guard: 'botsTurn', target: 'botTurn' },
                { target: 'playerTurn' },
            ],
        },
        botTurn: {
            tags: 'playing',
            after: { bot: [{ guard: 'drawing', target: 'advancing', actions: 'botDraw' }, { target: 'advancing', actions: 'botPlay' }] },
        },
        playerTurn: {
            tags: 'playing',
            on: {
                DRAW_STOCK: { guard: 'mineToDraw', target: 'advancing', actions: 'drawStock' },
                TAKE_PILE: { guard: 'mineToDraw', target: 'advancing', actions: 'takePile' },
                MELD: { guard: 'mineToPlay', target: 'advancing', actions: 'meld' },
                ADD: { guard: 'mineToPlay', target: 'advancing', actions: 'add' },
                DISCARD: { guard: 'mineToPlay', target: 'advancing', actions: 'discard' },
            },
        },
        settling: {
            tags: 'handOver',
            entry: 'scoreHand',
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
 * „Канаста“ as a state machine:
 *
 *   dealing (15 each) → advancing → playerTurn ─DRAW_STOCK / TAKE_PILE→ ─MELD / ADD … DISCARD→ advancing
 *                                → botTurn (draws, then melds and throws, a pause each) → advancing
 *   somebody out / the stock gone → settling ─NEXT_HAND→ dealing  |  gameOver (2500) ─NEW_GAME→ dealing
 */
export class CanastaLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
