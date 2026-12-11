import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { back, createContext, guess, key, newGame, type BullsCowsInput, type Step } from './moves';
import type { BullsCowsContext, BullsCowsEmitted, BullsCowsEvent, BullsCowsPhase } from './types';

interface Enqueue {
    assign(assigner: () => BullsCowsContext): void;
    emit(event: BullsCowsEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as BullsCowsInput, context: {} as BullsCowsContext, events: {} as BullsCowsEvent, emitted: {} as BullsCowsEmitted, tags: {} as BullsCowsPhase },
    guards: {
        over: ({ context }) => context.result !== null,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, digits: context.digits, tries: context.tries })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        key: enqueueActions(({ context, enqueue }, p: { digit: string }) => commit(enqueue, key(context, p.digit))),
        back: enqueueActions(({ context, enqueue }) => commit(enqueue, back(context))),
        guess: enqueueActions(({ context, enqueue }) => commit(enqueue, guess(context))),
    },
}).createMachine({
    id: 'bulls-cows',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'over', target: 'over' },
            on: {
                KEY: { actions: { type: 'key', params: ({ event }) => ({ digit: event.digit }) } },
                BACK: { actions: 'back' },
                GUESS: { actions: 'guess' },
            },
        },
        over: { tags: 'over' },
    },
});

/**
 * „Бикове и крави“:  playing (KEY / BACK type the guess, GUESS scores it) → over (all bulls, or the last
 * try spent). NEW_GAME (any time) → a new secret of a level.
 */
export class BullsCowsLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
