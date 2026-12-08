import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { betStep, broke, createContext, refill, setRisk, settle, spin, type Step, type WheelInput } from './moves';
import type { WheelContext, WheelEmitted, WheelEvent, WheelPhase } from './types';

interface Enqueue {
    assign(assigner: () => WheelContext): void;
    emit(event: WheelEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as WheelInput,
        context: {} as WheelContext,
        events: {} as WheelEvent,
        emitted: {} as WheelEmitted,
        tags: {} as WheelPhase,
    },
    guards: {
        broke: ({ context }) => broke(context),
        canSpin: ({ context }) => context.balance >= context.bet,
    },
    actions: {
        spin: enqueueActions(({ context, event, enqueue }) => event.type === 'SPIN' && commit(enqueue, spin(context, event.roll))),
        settle: enqueueActions(({ context, enqueue }) => commit(enqueue, settle(context))),
        betStep: enqueueActions(({ context, event, enqueue }) => event.type === 'BET_STEP' && commit(enqueue, betStep(context, event.step))),
        setRisk: enqueueActions(({ context, event, enqueue }) => event.type === 'SET_RISK' && commit(enqueue, setRisk(context, event.risk))),
        refill: enqueueActions(({ context, enqueue }) => commit(enqueue, refill(context))),
        deny: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'denied', reason: 'balance' })),
    },
}).createMachine({
    id: 'wheel-of-fortune',
    context: ({ input }) => createContext(input),
    initial: 'check',
    states: {
        check: { always: [{ guard: 'broke', target: 'broke' }, { target: 'ready' }] },
        ready: {
            tags: 'ready',
            on: {
                SPIN: [{ guard: 'canSpin', target: 'spinning', actions: 'spin' }, { actions: 'deny' }],
                BET_STEP: { actions: 'betStep' },
                SET_RISK: { actions: 'setRisk' },
            },
        },
        spinning: {
            tags: 'spinning',
            on: { SETTLED: { target: 'check', actions: 'settle' } },
        },
        broke: {
            tags: 'broke',
            on: { SPIN: { actions: 'deny' }, SET_RISK: { actions: 'setRisk' }, REFILL: { target: 'check', actions: 'refill' } },
        },
    },
});

/**
 * „Колело на късмета“ as a state machine: ready (bet, risk) → SPIN (the game's roll picks the sector; the
 * bet leaves the bank) → spinning until the wheel stops (SETTLED pays the sector) → ready, or broke when
 * the bank is below the smallest bet (REFILL fills it).
 */
export class WheelLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
