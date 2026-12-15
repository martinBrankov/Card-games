import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { autoStep, betStep, cashOut, cashed, createContext, fell, late, place, refill, refuse, round, type FlightInput, type Step } from './moves';
import type { FlightContext, FlightEmitted, FlightEvent } from './types';

interface Enqueue {
    assign(assigner: () => FlightContext): void;
    emit(event: FlightEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as FlightInput,
        context: {} as FlightContext,
        events: {} as FlightEvent,
        emitted: {} as FlightEmitted,
    },
}).createMachine({
    id: 'flight',
    context: ({ input }) => createContext(input),
    on: {
        RESET_SETTINGS: { actions: enqueueActions(({ context, enqueue }) => {
            const defaults = createContext();
            enqueue.assign(() => ({ ...context, bet: defaults.bet, auto: defaults.auto }));
        }) },
        BALANCE: { actions: enqueueActions(({context,event,enqueue}) => enqueue.assign(() => ({...context,balance:event.balance}))) },
        ROUND: { actions: enqueueActions(({ context, event, enqueue }) => commit(enqueue, round(context, event.round, event.phase))) },
        BET_STEP: { actions: enqueueActions(({ context, event, enqueue }) => commit(enqueue, betStep(context, event.step))) },
        AUTO_STEP: { actions: enqueueActions(({ context, event, enqueue }) => commit(enqueue, autoStep(context, event.step))) },
        PLACE: { actions: enqueueActions(({ context, event, enqueue }) => commit(enqueue, place(context, event.slot))) },
        REFUSED: { actions: enqueueActions(({ context, event, enqueue }) => commit(enqueue, refuse(context, event.slot, event.round))) },
        CASHOUT: { actions: enqueueActions(({ context, event, enqueue }) => commit(enqueue, cashOut(context, event.slot))) },
        CASHED: { actions: enqueueActions(({ context, event, enqueue }) => commit(enqueue, cashed(context, event.multiplier, event.slot, event.round))) },
        FELL: { actions: enqueueActions(({ context, event, enqueue }) => commit(enqueue, fell(context, event.slot, event.round, event.multiplier))) },
        LATE: { actions: enqueueActions(({ context, event, enqueue }) => commit(enqueue, late(context, event.slot, event.round))) },
        REFILL: { actions: enqueueActions(({ context, enqueue }) => commit(enqueue, refill(context))) },
    },
});

/**
 * The player's side of „Полет“ as a state machine: the room's rounds come in (ROUND, from the server's
 * views); PLACE takes the bet out of the bank for the next flight (REFUSED gives it back), CASHOUT asks to
 * get out, CASHED pays bet × multiplier (asked for or the auto target), the end of a flight loses an open
 * bet. The flight itself – when it ends, who is out at what – is the server's.
 */
export class FlightLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
