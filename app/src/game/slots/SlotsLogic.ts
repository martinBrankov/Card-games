import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { betStep, broke, createContext, refill, setLines, settle, spin, type SlotsInput, type Step } from './moves';
import type { SlotsContext, SlotsEmitted, SlotsEvent, SlotsPhase } from './types';

interface Enqueue {
    assign(assigner: () => SlotsContext): void;
    emit(event: SlotsEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as SlotsInput,
        context: {} as SlotsContext,
        events: {} as SlotsEvent,
        emitted: {} as SlotsEmitted,
        tags: {} as SlotsPhase,
    },
    guards: {
        broke: ({ context }) => broke(context),
        canSpin: ({ context }) => context.balance >= context.bet,
    },
    actions: {
        spin: enqueueActions(({ context, event, enqueue }) => event.type === 'SPIN' && commit(enqueue, spin(context, event.stops))),
        settle: enqueueActions(({ context, enqueue }) => commit(enqueue, settle(context))),
        betStep: enqueueActions(({ context, event, enqueue }) => event.type === 'BET_STEP' && commit(enqueue, betStep(context, event.step))),
        setLines: enqueueActions(({ context, event, enqueue }) => event.type === 'SET_LINES' && commit(enqueue, setLines(context, event.lines))),
        refill: enqueueActions(({ context, enqueue }) => commit(enqueue, refill(context))),
        deny: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'denied', reason: 'balance' })),
    },
}).createMachine({
    id: 'slots',
    context: ({ input }) => createContext(input),
    initial: 'check',
    states: {
        check: { always: [{ guard: 'broke', target: 'broke' }, { target: 'ready' }] },
        ready: {
            tags: 'ready',
            on: {
                SPIN: [{ guard: 'canSpin', target: 'spinning', actions: 'spin' }, { actions: 'deny' }],
                BET_STEP: { actions: 'betStep' },
                SET_LINES: { actions: 'setLines' },
            },
        },
        spinning: {
            tags: 'spinning',
            on: { SETTLED: { target: 'check', actions: 'settle' } },
        },
        broke: {
            tags: 'broke',
            on: { SPIN: { actions: 'deny' }, SET_LINES: { actions: 'setLines' }, REFILL: { target: 'check', actions: 'refill' } },
        },
    },
});

/**
 * „Слот“ as a state machine: ready (bet, lines) → SPIN (the game's random stops give the window; the bet
 * leaves the bank) → spinning until the reels stop (SETTLED pays the lines) → ready, or broke (REFILL).
 */
export class SlotsLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
