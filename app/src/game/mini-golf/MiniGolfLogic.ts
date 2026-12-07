import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, holeDone, isLastHole, maxedOut, next, shot, water, type MiniGolfInput, type Step } from './moves';
import type { MiniGolfContext, MiniGolfEmitted, MiniGolfEvent, MiniGolfPhase } from './types';

interface Enqueue {
    assign(assigner: () => MiniGolfContext): void;
    emit(event: MiniGolfEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as MiniGolfInput,
        context: {} as MiniGolfContext,
        events: {} as MiniGolfEvent,
        emitted: {} as MiniGolfEmitted,
        tags: {} as MiniGolfPhase,
    },
    guards: {
        maxedOut: ({ context }) => maxedOut(context),
        lastHole: ({ context }) => isLastHole(context),
    },
    actions: {
        started: enqueueActions(({ enqueue }) => {
            enqueue.emit({ type: 'started' });
            enqueue.emit({ type: 'hole', hole: 0 });
        }),
        shot: enqueueActions(({ context, enqueue }) => commit(enqueue, shot(context))),
        water: enqueueActions(({ context, enqueue }) => commit(enqueue, water(context))),
        sunk: enqueueActions(({ context, enqueue }) => commit(enqueue, holeDone(context, true))),
        maxed: enqueueActions(({ context, enqueue }) => commit(enqueue, holeDone(context, false))),
        next: enqueueActions(({ context, enqueue }) => commit(enqueue, next(context))),
        reset: enqueueActions(({ context, enqueue }) => {
            enqueue.assign(() => createContext({ best: context.best }));
            enqueue.emit({ type: 'started' });
            enqueue.emit({ type: 'hole', hole: 0 });
        }),
    },
}).createMachine({
    id: 'mini-golf',
    context: ({ input }) => createContext(input),
    initial: 'aiming',
    entry: 'started',
    on: {
        NEW_GAME: { target: '.aiming', actions: 'reset' },
    },
    states: {
        aiming: { tags: 'aiming', on: { SHOT: { target: 'rolling', actions: 'shot' } } },
        rolling: {
            tags: 'rolling',
            on: {
                SUNK: { target: 'holeDone', actions: 'sunk' },
                WATER: { target: 'afterShot', actions: 'water' },
                STOPPED: { target: 'afterShot' },
            },
        },
        afterShot: { always: [{ guard: 'maxedOut', target: 'holeDone', actions: 'maxed' }, { target: 'aiming' }] },
        holeDone: { tags: 'holeDone', on: { NEXT: [{ guard: 'lastHole', target: 'over', actions: 'next' }, { target: 'aiming', actions: 'next' }] } },
        over: { tags: 'over' },
    },
});

/**
 * „Мини голф“ as a state machine: aiming (SHOT) → rolling (SUNK → holeDone; WATER: +1 and back; STOPPED)
 * → aiming, or holeDone after MAX_STROKES → NEXT → the next hole, after the 9th → over (total vs par,
 * the record). NEW_GAME any time. The rolling is physics (`course.ts`).
 */
export class MiniGolfLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
