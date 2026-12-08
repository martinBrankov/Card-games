import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { betStep, broke, createContext, deal, play, refill, settle, stake, type BingoInput, type Step } from './moves';
import type { BingoContext, BingoEmitted, BingoEvent, BingoPhase } from './types';

interface Enqueue {
    assign(assigner: () => BingoContext): void;
    emit(event: BingoEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as BingoInput,
        context: {} as BingoContext,
        events: {} as BingoEvent,
        emitted: {} as BingoEmitted,
        tags: {} as BingoPhase,
    },
    guards: {
        broke: ({ context }) => broke(context),
        canPlay: ({ context }) => context.balance >= stake(context),
    },
    actions: {
        deal: enqueueActions(({ context, event, enqueue }) => event.type === 'DEAL' && commit(enqueue, deal(context, event.cards))),
        play: enqueueActions(({ context, event, enqueue }) => event.type === 'PLAY' && commit(enqueue, play(context, event.balls))),
        settle: enqueueActions(({ context, enqueue }) => commit(enqueue, settle(context))),
        betStep: enqueueActions(({ context, event, enqueue }) => event.type === 'BET_STEP' && commit(enqueue, betStep(context, event.step))),
        refill: enqueueActions(({ context, enqueue }) => commit(enqueue, refill(context))),
        deny: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'denied', reason: 'balance' })),
    },
}).createMachine({
    id: 'bingo',
    context: ({ input }) => createContext(input),
    initial: 'check',
    states: {
        check: { always: [{ guard: 'broke', target: 'broke' }, { target: 'ready' }] },
        ready: {
            tags: 'ready',
            on: {
                DEAL: { target: 'check', actions: 'deal' },
                BET_STEP: { actions: 'betStep' },
                PLAY: [{ guard: 'canPlay', target: 'drawing', actions: 'play' }, { actions: 'deny' }],
            },
        },
        drawing: {
            tags: 'drawing',
            on: { DONE: { target: 'check', actions: 'settle' } },
        },
        broke: {
            tags: 'broke',
            on: { DEAL: { target: 'check', actions: 'deal' }, REFILL: { target: 'check', actions: 'refill' } },
        },
    },
});

/**
 * „Бинго“ as a state machine: ready (DEAL new cards, BET_STEP) → PLAY (the cards are paid for; the game's
 * balls decide the first bingo) → drawing while the balls are shown (DONE pays) → ready, or broke (REFILL).
 */
export class BingoLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
