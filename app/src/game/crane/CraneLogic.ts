import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, landed, missed, start, type CraneContext, type CraneEmitted, type CraneEvent, type CraneInput, type CranePhase, type Step } from './moves';

interface Enqueue {
    assign(assigner: () => CraneContext): void;
    emit(event: CraneEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as CraneInput,
        context: {} as CraneContext,
        events: {} as CraneEvent,
        emitted: {} as CraneEmitted,
        tags: {} as CranePhase,
    },
    guards: {
        alive: ({ context }) => context.lives > 0,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'start', mode: context.mode })),
        dropped: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'dropped' })),
        landed: enqueueActions(({ context, event, enqueue }) => event.type === 'LANDED' && commit(enqueue, landed(context, event.perfect))),
        missed: enqueueActions(({ context, enqueue }) => commit(enqueue, missed(context))),
        retry: enqueueActions(({ context, enqueue }) => commit(enqueue, start(context.mode, context.record))),
        play: enqueueActions(({ context, event, enqueue }) => event.type === 'PLAY' && commit(enqueue, start(event.mode, context.record))),
    },
}).createMachine({
    id: 'crane',
    context: ({ input }) => createContext(input),
    initial: 'swinging',
    entry: 'started',
    on: {
        PLAY: { target: '.swinging', actions: 'play' },
        RETRY: { target: '.swinging', actions: 'retry' },
    },
    states: {
        swinging: { tags: 'swinging', on: { DROP: { target: 'falling', actions: 'dropped' } } },
        falling: {
            tags: 'falling',
            on: {
                LANDED: { target: 'swinging', actions: 'landed' },
                MISSED: { target: 'checking', actions: 'missed' },
            },
        },
        checking: { always: [{ guard: 'alive', target: 'swinging' }, { target: 'over' }] },
        over: { tags: 'over' },
    },
});

/**
 * „Кран“ as a state machine: swinging (DROP lets the block go) → falling (LANDED: a floor, points, the
 * combo; MISSED: a life) → swinging, or over when no lives are left. PLAY (a mode) / RETRY any time.
 * The swing, the fall and the landing are physics (`site.ts`).
 */
export class CraneLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
