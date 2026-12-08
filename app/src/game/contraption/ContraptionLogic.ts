import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { basket, createContext, startLevel, type MachineContext, type MachineEmitted, type MachineEvent, type MachineInput, type MachinePhase, type Step } from './moves';

interface Enqueue {
    assign(assigner: () => MachineContext): void;
    emit(event: MachineEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as MachineInput,
        context: {} as MachineContext,
        events: {} as MachineEvent,
        emitted: {} as MachineEmitted,
        tags: {} as MachinePhase,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'level', level: context.level })),
        parts: enqueueActions(({ context, event, enqueue }) => event.type === 'PARTS' && enqueue.assign(() => ({ ...context, used: event.used }))),
        run: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'started' })),
        basket: enqueueActions(({ context, enqueue }) => commit(enqueue, basket(context))),
        missed: enqueueActions(({ context, event, enqueue }) => event.type === 'MISSED' && enqueue.emit({ type: 'failed', level: context.level, reason: event.reason })),
        reset: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'reset' })),
        next: enqueueActions(({ context, enqueue }) => commit(enqueue, startLevel(context, context.level + 1))),
        play: enqueueActions(({ context, event, enqueue }) => event.type === 'PLAY' && commit(enqueue, startLevel(context, event.level))),
    },
}).createMachine({
    id: 'contraption',
    context: ({ input }) => createContext(input),
    initial: 'building',
    entry: 'started',
    on: { PLAY: { target: '.building', actions: 'play' } },
    states: {
        building: { tags: 'building', on: { PARTS: { actions: 'parts' }, START: { target: 'running', actions: 'run' } } },
        running: { tags: 'running', on: { BASKET: { target: 'won', actions: 'basket' }, MISSED: { target: 'failed', actions: 'missed' }, RESET: { target: 'building', actions: 'reset' } } },
        won: { tags: 'won', on: { RESET: { target: 'building', actions: 'reset' }, NEXT: { target: 'building', actions: 'next' } } },
        failed: { tags: 'failed', on: { RESET: { target: 'building', actions: 'reset' } } },
    },
});

/**
 * „Верижна машина“ as a state machine: building (PARTS as parts are placed; START lets the ball go) →
 * running (BASKET: won, stars for using few parts, the next puzzle opens; MISSED: failed) → RESET back to
 * building (the parts stay). PLAY / NEXT start a puzzle. The run is physics (`machine.ts`).
 */
export class ContraptionLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
