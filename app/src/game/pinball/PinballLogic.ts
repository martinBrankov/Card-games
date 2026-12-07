import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, drain, hit, lastBall, type PinballInput, type Step } from './moves';
import type { PinballContext, PinballEmitted, PinballEvent, PinballPhase } from './types';

interface Enqueue {
    assign(assigner: () => PinballContext): void;
    emit(event: PinballEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as PinballInput,
        context: {} as PinballContext,
        events: {} as PinballEvent,
        emitted: {} as PinballEmitted,
        tags: {} as PinballPhase,
    },
    guards: {
        lastBall: ({ context }) => lastBall(context),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => {
            enqueue.emit({ type: 'started' });
            enqueue.emit({ type: 'ready', ball: context.ball });
        }),
        launched: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'launched' })),
        hit: enqueueActions(({ context, event, enqueue }) => event.type === 'HIT' && commit(enqueue, hit(context, event.hit, event.index))),
        drain: enqueueActions(({ context, enqueue }) => commit(enqueue, drain(context))),
        reset: enqueueActions(({ context, enqueue }) => {
            const fresh = createContext({ best: context.best });
            enqueue.assign(() => fresh);
            enqueue.emit({ type: 'started' });
            enqueue.emit({ type: 'ready', ball: 1 });
        }),
    },
}).createMachine({
    id: 'pinball',
    context: ({ input }) => createContext(input),
    initial: 'ready',
    entry: 'started',
    on: {
        NEW_GAME: { target: '.ready', actions: 'reset' },
    },
    states: {
        ready: { tags: 'ready', on: { LAUNCH: { target: 'playing', actions: 'launched' } } },
        playing: {
            tags: 'playing',
            on: {
                HIT: { actions: 'hit' },
                DRAIN: [{ guard: 'lastBall', target: 'over', actions: 'drain' }, { target: 'ready', actions: 'drain' }],
            },
        },
        over: { tags: 'over' },
    },
});

/**
 * „Пинбол“ as a state machine: ready (the ball in the lane; LAUNCH) → playing (HIT from the physics:
 * points, lit targets, the bonus; DRAIN) → ready with the next ball, after the 3rd → over (the record).
 * NEW_GAME any time. The ball, the flippers and the kicks are physics (`table.ts`).
 */
export class PinballLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
