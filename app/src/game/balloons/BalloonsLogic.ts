import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, escaped, newRound, spawn, tap, type BalloonsInput, type Step } from './moves';
import type { BalloonsContext, BalloonsEmitted, BalloonsEvent, BalloonsPhase } from './types';

interface Enqueue {
    assign(assigner: () => BalloonsContext): void;
    emit(event: BalloonsEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as BalloonsInput,
        context: {} as BalloonsContext,
        events: {} as BalloonsEvent,
        emitted: {} as BalloonsEmitted,
        tags: {} as BalloonsPhase,
    },
    guards: {
        done: ({ context }) => context.done,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, mode: context.mode, goal: context.goal, target: context.target })),
        newRound: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newRound(context, p.level))),
        spawn: enqueueActions(({ context, enqueue }) => commit(enqueue, spawn(context))),
        tap: enqueueActions(({ context, enqueue }, p: { id: number }) => commit(enqueue, tap(context, p.id))),
        escaped: enqueueActions(({ context, enqueue }, p: { id: number }) => commit(enqueue, escaped(context, p.id))),
    },
}).createMachine({
    id: 'balloons',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: {
        NEW_GAME: { target: '.playing', actions: { type: 'newRound', params: ({ event }) => ({ level: event.level }) } },
        NEXT: { target: '.playing', actions: { type: 'newRound', params: ({ context }) => ({ level: context.level }) } },
        ESCAPED: { actions: { type: 'escaped', params: ({ event }) => ({ id: event.id }) } },
    },
    states: {
        playing: {
            tags: 'playing',
            on: {
                SPAWN: { actions: 'spawn' },
                TAP: { target: 'check', actions: { type: 'tap', params: ({ event }) => ({ id: event.id }) } },
            },
        },
        check: { always: [{ guard: 'done', target: 'done' }, { target: 'playing' }] },
        done: { tags: 'done' },
    },
});

/**
 * „Балони“ as a state machine:  playing ─SPAWN→ a new balloon, ─TAP→ check → playing | done (the
 * round's goal popped); NEXT → a new round (a new colour), NEW_GAME → another level.
 */
export class BalloonsLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
