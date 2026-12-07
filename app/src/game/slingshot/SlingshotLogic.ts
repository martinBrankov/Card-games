import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { LEVELS } from './levels';
import { broke, createContext, settle, shot, startLevel, type SlingshotInput, type Step } from './moves';
import type { SlingshotContext, SlingshotEmitted, SlingshotEvent, SlingshotPhase } from './types';

interface Enqueue {
    assign(assigner: () => SlingshotContext): void;
    emit(event: SlingshotEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as SlingshotInput,
        context: {} as SlingshotContext,
        events: {} as SlingshotEvent,
        emitted: {} as SlingshotEmitted,
        tags: {} as SlingshotPhase,
    },
    guards: {
        won: ({ context }) => context.jarsLeft === 0,
        failed: ({ context }) => context.stones === 0,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'level', level: context.level })),
        shot: enqueueActions(({ context, enqueue }) => commit(enqueue, shot(context))),
        broke: enqueueActions(({ context, event, enqueue }) => event.type === 'BROKE' && commit(enqueue, broke(context, event.what))),
        settle: enqueueActions(({ context, enqueue }) => commit(enqueue, settle(context))),
        retry: enqueueActions(({ context, enqueue }) => commit(enqueue, startLevel(context.level, context.opened))),
        next: enqueueActions(({ context, enqueue }) => commit(enqueue, startLevel(Math.min(LEVELS.length - 1, context.level + 1), context.opened))),
        play: enqueueActions(({ context, event, enqueue }) => event.type === 'PLAY' && commit(enqueue, startLevel(event.level, context.opened))),
    },
}).createMachine({
    id: 'slingshot',
    context: ({ input }) => createContext(input),
    initial: 'aiming',
    entry: 'started',
    on: {
        PLAY: { target: '.aiming', actions: 'play' },
        RETRY: { target: '.aiming', actions: 'retry' },
        // a late fall can break things after the shot settled
        BROKE: { actions: 'broke' },
    },
    states: {
        aiming: { tags: 'aiming', always: [{ guard: 'won', target: 'won', actions: 'settle' }], on: { SHOT: { target: 'flying', actions: 'shot' } } },
        flying: {
            tags: 'flying',
            on: {
                SETTLED: [{ guard: 'won', target: 'won', actions: 'settle' }, { guard: 'failed', target: 'failed', actions: 'settle' }, { target: 'aiming' }],
            },
        },
        won: { tags: 'won', on: { NEXT: { target: 'aiming', actions: 'next' } } },
        failed: { tags: 'failed' },
    },
});

/**
 * „Прашка“ as a state machine: aiming (SHOT takes a stone) → flying (BROKE: points; SETTLED when all is
 * still) → aiming, won (no amphorae left: the stones left are a bonus; NEXT → the next level) or failed
 * (no stones; RETRY). PLAY / RETRY any time. The flight, the falls and the breaking are physics (`range.ts`).
 */
export class SlingshotLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
