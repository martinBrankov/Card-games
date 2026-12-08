import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { crashed, createContext, delivered, lost, startLevel, type CargoContext, type CargoEmitted, type CargoEvent, type CargoInput, type CargoPhase, type Step } from './moves';

interface Enqueue {
    assign(assigner: () => CargoContext): void;
    emit(event: CargoEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as CargoInput,
        context: {} as CargoContext,
        events: {} as CargoEvent,
        emitted: {} as CargoEmitted,
        tags: {} as CargoPhase,
    },
    guards: {
        carrying: ({ context }) => context.left > 0,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'level', level: context.level })),
        lost: enqueueActions(({ context, enqueue }) => commit(enqueue, lost(context))),
        delivered: enqueueActions(({ context, enqueue }) => commit(enqueue, delivered(context))),
        crashed: enqueueActions(({ context, event, enqueue }) => event.type === 'CRASHED' && commit(enqueue, crashed(context, event.reason))),
        retry: enqueueActions(({ context, enqueue }) => commit(enqueue, startLevel(context, context.level))),
        next: enqueueActions(({ context, enqueue }) => commit(enqueue, startLevel(context, context.level + 1))),
        play: enqueueActions(({ context, event, enqueue }) => event.type === 'PLAY' && commit(enqueue, startLevel(context, event.level))),
    },
}).createMachine({
    id: 'cargo-truck',
    context: ({ input }) => createContext(input),
    initial: 'driving',
    entry: 'started',
    on: {
        PLAY: { target: '.driving', actions: 'play' },
        RETRY: { target: '.driving', actions: 'retry' },
    },
    states: {
        driving: {
            tags: 'driving',
            on: {
                LOST: { actions: 'lost' },
                DELIVERED: { guard: 'carrying', target: 'won', actions: 'delivered' },
                CRASHED: { target: 'failed', actions: 'crashed' },
            },
        },
        won: { tags: 'won', on: { NEXT: { target: 'driving', actions: 'next' } } },
        failed: { tags: 'failed' },
    },
});

/**
 * „Камион с товар“ as a state machine: driving (LOST takes a crate; DELIVERED at the flag; CRASHED when it
 * turns over, sinks or has nothing left) → won (stars for the crates; NEXT) or failed (RETRY). The
 * driving itself is physics (`drive.ts`).
 */
export class CargoTruckLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
