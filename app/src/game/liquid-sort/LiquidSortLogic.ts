import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { addTube, createContext, hint, newGame, reset, tap, undo, type LiquidSortInput, type Step } from './moves';
import type { LiquidSortContext, LiquidSortEmitted, LiquidSortEvent, LiquidSortPhase } from './types';

interface Enqueue {
    assign(assigner: () => LiquidSortContext): void;
    emit(event: LiquidSortEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as LiquidSortInput, context: {} as LiquidSortContext, events: {} as LiquidSortEvent, emitted: {} as LiquidSortEmitted, tags: {} as LiquidSortPhase },
    guards: { won: ({ context }) => context.won },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        tap: enqueueActions(({ context, event, enqueue }) => event.type === 'TAP' && commit(enqueue, tap(context, event.tube))),
        undo: enqueueActions(({ context, enqueue }) => commit(enqueue, undo(context))),
        reset: enqueueActions(({ context, enqueue }) => commit(enqueue, reset(context))),
        hint: enqueueActions(({ context, enqueue }) => commit(enqueue, hint(context))),
        addTube: enqueueActions(({ context, enqueue }) => commit(enqueue, addTube(context))),
    },
}).createMachine({
    id: 'liquid-sort',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'won', target: 'won' },
            on: { TAP: { actions: 'tap' }, UNDO: { actions: 'undo' }, RESET: { actions: 'reset' }, HINT: { actions: 'hint' }, ADD_TUBE: { actions: 'addTube' } },
        },
        won: { tags: 'won' },
    },
});

/**
 * „Сортирай течностите“: playing (TAP picks / pours, UNDO, RESET, HINT pours for you, ADD_TUBE once) → won (every
 * tube empty or full of one colour). NEW_GAME (any time) → a new puzzle of a level.
 */
export class LiquidSortLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
