import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, newGame, next, paint, pick, undo, type ColouringInput, type Step } from './moves';
import { LEVELS } from './rules';
import type { ColouringContext, ColouringEmitted, ColouringEvent, ColouringPhase } from './types';

interface Enqueue {
    assign(assigner: () => ColouringContext): void;
    emit(event: ColouringEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as ColouringInput, context: {} as ColouringContext, events: {} as ColouringEvent, emitted: {} as ColouringEmitted, tags: {} as ColouringPhase },
    guards: { done: ({ context }) => context.done },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, picture: context.picture, sample: LEVELS[context.level].sample })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        next: enqueueActions(({ context, enqueue }) => commit(enqueue, next(context))),
        pick: enqueueActions(({ context, event, enqueue }) => event.type === 'PICK' && commit(enqueue, pick(context, event.colour))),
        paint: enqueueActions(({ context, event, enqueue }) => event.type === 'PAINT' && commit(enqueue, paint(context, event.area))),
        undo: enqueueActions(({ context, enqueue }) => commit(enqueue, undo(context))),
    },
}).createMachine({
    id: 'colouring',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: {
        NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } },
        NEXT: { target: '.playing', actions: 'next' },
        PICK: { actions: 'pick' },
    },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'done', target: 'done' },
            on: { PAINT: { actions: 'paint' }, UNDO: { actions: 'undo' }, SKIP: { actions: 'next' } },
        },
        done: { tags: 'done' },
    },
});

/** „Оцветяване“: playing (PICK, PAINT, UNDO, SKIP) → done (the picture is coloured); NEXT → the next picture, NEW_GAME → a new deck of an age. */
export class ColouringLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
