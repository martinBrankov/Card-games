import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { betStep, broke, buy, createContext, refill, settle, type ScratchInput, type Step } from './moves';
import type { ScratchContext, ScratchEmitted, ScratchEvent, ScratchPhase } from './types';

interface Enqueue {
    assign(assigner: () => ScratchContext): void;
    emit(event: ScratchEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as ScratchInput,
        context: {} as ScratchContext,
        events: {} as ScratchEvent,
        emitted: {} as ScratchEmitted,
        tags: {} as ScratchPhase,
    },
    guards: {
        broke: ({ context }) => broke(context),
        canBuy: ({ context }) => context.balance >= context.bet,
    },
    actions: {
        buy: enqueueActions(({ context, event, enqueue }) => event.type === 'BUY' && commit(enqueue, buy(context, event.ticket))),
        settle: enqueueActions(({ context, enqueue }) => commit(enqueue, settle(context))),
        betStep: enqueueActions(({ context, event, enqueue }) => event.type === 'BET_STEP' && commit(enqueue, betStep(context, event.step))),
        refill: enqueueActions(({ context, enqueue }) => commit(enqueue, refill(context))),
        deny: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'denied', reason: 'balance' })),
    },
}).createMachine({
    id: 'scratch',
    context: ({ input }) => createContext(input),
    initial: 'check',
    states: {
        check: { always: [{ guard: 'broke', target: 'broke' }, { target: 'ready' }] },
        ready: {
            tags: 'ready',
            on: {
                BUY: [{ guard: 'canBuy', target: 'scratching', actions: 'buy' }, { actions: 'deny' }],
                BET_STEP: { actions: 'betStep' },
            },
        },
        scratching: {
            tags: 'scratching',
            on: { DONE: { target: 'check', actions: 'settle' } },
        },
        broke: {
            tags: 'broke',
            on: { REFILL: { target: 'check', actions: 'refill' } },
        },
    },
});

/**
 * „Скратч“ as a state machine: ready (BET_STEP = the ticket's price) → BUY (the game's printed ticket; the
 * price leaves the bank) → scratching until every cell is open (DONE pays) → ready, or broke (REFILL).
 */
export class ScratchLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
