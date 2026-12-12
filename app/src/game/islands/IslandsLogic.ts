import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, hint, newGame, reset, swipe, tap, undo, type IslandsInput, type Step } from './moves';
import type { IslandsContext, IslandsEmitted, IslandsEvent, IslandsPhase } from './types';

interface Enqueue {
    assign(assigner: () => IslandsContext): void;
    emit(event: IslandsEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as IslandsInput, context: {} as IslandsContext, events: {} as IslandsEvent, emitted: {} as IslandsEmitted, tags: {} as IslandsPhase },
    guards: { won: ({ context }) => context.won },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        tap: enqueueActions(({ context, event, enqueue }) => event.type === 'TAP' && commit(enqueue, tap(context, event.cell))),
        swipe: enqueueActions(({ context, event, enqueue }) => event.type === 'SWIPE' && commit(enqueue, swipe(context, event.cell, event.dir))),
        undo: enqueueActions(({ context, enqueue }) => commit(enqueue, undo(context))),
        reset: enqueueActions(({ context, enqueue }) => commit(enqueue, reset(context))),
        hint: enqueueActions(({ context, enqueue }) => commit(enqueue, hint(context))),
    },
}).createMachine({
    id: 'islands',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'won', target: 'won' },
            on: { TAP: { actions: 'tap' }, SWIPE: { actions: 'swipe' }, UNDO: { actions: 'undo' }, RESET: { actions: 'reset' }, HINT: { actions: 'hint' } },
        },
        won: { tags: 'won' },
    },
});

/**
 * „Мостове между острови“: playing (TAP / SWIPE build bridges, UNDO, RESET, HINT) → won (every island has its
 * number, nothing crosses, all joined). NEW_GAME (any time) → a new puzzle of a level.
 */
export class IslandsLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
