import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { betStep, broke, createContext, drop, land, refill, setRisk, type PlinkoInput, type Step } from './moves';
import type { PlinkoContext, PlinkoEmitted, PlinkoEvent, PlinkoPhase } from './types';

interface Enqueue {
    assign(assigner: () => PlinkoContext): void;
    emit(event: PlinkoEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as PlinkoInput,
        context: {} as PlinkoContext,
        events: {} as PlinkoEvent,
        emitted: {} as PlinkoEmitted,
        tags: {} as PlinkoPhase,
    },
    guards: {
        broke: ({ context }) => broke(context),
    },
    actions: {
        drop: enqueueActions(({ context, enqueue }) => commit(enqueue, drop(context))),
        land: enqueueActions(({ context, event, enqueue }) => event.type === 'LANDED' && commit(enqueue, land(context, event.slot, event.bet, event.risk))),
        betStep: enqueueActions(({ context, event, enqueue }) => event.type === 'BET_STEP' && commit(enqueue, betStep(context, event.step))),
        setRisk: enqueueActions(({ context, event, enqueue }) => event.type === 'SET_RISK' && commit(enqueue, setRisk(context, event.risk))),
        refill: enqueueActions(({ context, enqueue }) => commit(enqueue, refill(context))),
        deny: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'denied', reason: 'balance' })),
    },
}).createMachine({
    id: 'plinko',
    context: ({ input }) => createContext(input),
    initial: 'check',
    on: {
        LANDED: { target: '.check', actions: 'land' },
        BET_STEP: { actions: 'betStep' },
        SET_RISK: { actions: 'setRisk' },
    },
    states: {
        check: { always: [{ guard: 'broke', target: 'broke' }, { target: 'playing' }] },
        playing: {
            tags: 'playing',
            on: { DROP: { actions: 'drop' } },
        },
        broke: {
            tags: 'broke',
            on: { DROP: { actions: 'deny' }, REFILL: { target: 'check', actions: 'refill' } },
        },
    },
});

/**
 * „Плинко“ as a state machine: playing (DROP takes the bet; LANDED pays the slot) ⇄ broke (the bank is
 * below the smallest bet and no ball is falling; REFILL fills it again). BET_STEP / SET_RISK any time;
 * a ball pays with the bet and risk it was dropped with. The bounces themselves are physics (`board.ts`).
 */
export class PlinkoLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
