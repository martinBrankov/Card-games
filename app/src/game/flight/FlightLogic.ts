import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { autoStep, betStep, cashOut, cashed, createContext, late, place, refill, refuse, round, type FlightInput, type Step } from './moves';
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
        BALANCE: { actions: enqueueActions(({context,event,enqueue}) => enqueue.assign(() => ({...context,balance:event.balance}))) },
        ROUND: { actions: enqueueActions(({ context, event, enqueue }) => commit(enqueue, round(context, event.round, event.phase))) },
        BET_STEP: { actions: enqueueActions(({ context, event, enqueue }) => commit(enqueue, betStep(context, event.step))) },
        AUTO_STEP: { actions: enqueueActions(({ context, event, enqueue }) => commit(enqueue, autoStep(context, event.step))) },
        PLACE: { actions: enqueueActions(({ context, enqueue }) => commit(enqueue, place(context))) },
        REFUSED: { actions: enqueueActions(({ context, enqueue }) => commit(enqueue, refuse(context))) },
        CASHOUT: { actions: enqueueActions(({ context, enqueue }) => commit(enqueue, cashOut(context))) },
        CASHED: { actions: enqueueActions(({ context, event, enqueue }) => commit(enqueue, cashed(context, event.multiplier))) },
        LATE: { actions: enqueueActions(({ context, enqueue }) => commit(enqueue, late(context))) },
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
