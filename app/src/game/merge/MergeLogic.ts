import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, drop, merged, newGame, over, type MergeInput, type Step } from './moves';
import type { MergeContext, MergeEmitted, MergeEvent, MergePhase } from './types';

interface Enqueue {
    assign(assigner: () => MergeContext): void;
    emit(event: MergeEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as MergeInput,
        context: {} as MergeContext,
        events: {} as MergeEvent,
        emitted: {} as MergeEmitted,
        tags: {} as MergePhase,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', current: context.current, next: context.next })),
        drop: enqueueActions(({ context, enqueue }) => commit(enqueue, drop(context))),
        merged: enqueueActions(({ context, event, enqueue }) => event.type === 'MERGED' && commit(enqueue, merged(context, event.level))),
        over: enqueueActions(({ context, enqueue }) => commit(enqueue, over(context))),
        newGame: enqueueActions(({ context, event, enqueue }) => event.type === 'NEW_GAME' && commit(enqueue, newGame(context, event.seed))),
    },
}).createMachine({
    id: 'merge',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: {
        NEW_GAME: { target: '.playing', actions: 'newGame' },
    },
    states: {
        playing: {
            tags: 'playing',
            on: {
                DROP: { actions: 'drop' },
                MERGED: { actions: 'merged' },
                OVERFLOW: { target: 'over', actions: 'over' },
            },
        },
        over: { tags: 'over' },
    },
});

/**
 * „Сливане“ as a state machine: playing (DROP: the claw's treasure falls, the next comes; MERGED: points)
 * → over (OVERFLOW: the chest stayed full above the line); NEW_GAME any time. Which treasures come is
 * seeded in the context; the falling, rolling and touching are physics (`jar.ts`).
 */
export class MergeLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
