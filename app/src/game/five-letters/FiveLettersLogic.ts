import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { back, createContext, guess, key, newGame, type FiveLettersInput, type Step } from './moves';
import type { FiveLettersContext, FiveLettersEmitted, FiveLettersEvent, FiveLettersPhase } from './types';

interface Enqueue {
    assign(assigner: () => FiveLettersContext): void;
    emit(event: FiveLettersEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as FiveLettersInput, context: {} as FiveLettersContext, events: {} as FiveLettersEvent, emitted: {} as FiveLettersEmitted, tags: {} as FiveLettersPhase },
    guards: {
        over: ({ context }) => context.result !== null,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, tries: context.tries })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        key: enqueueActions(({ context, enqueue }, p: { letter: string }) => commit(enqueue, key(context, p.letter))),
        back: enqueueActions(({ context, enqueue }) => commit(enqueue, back(context))),
        guess: enqueueActions(({ context, event, enqueue }) => event.type === 'GUESS' && commit(enqueue, guess(context, event.force))),
    },
}).createMachine({
    id: 'five-letters',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'over', target: 'over' },
            on: {
                KEY: { actions: { type: 'key', params: ({ event }) => ({ letter: event.letter }) } },
                BACK: { actions: 'back' },
                GUESS: { actions: 'guess' },
            },
        },
        over: { tags: 'over' },
    },
});

/**
 * „Дума от 5 букви“:  playing (KEY / BACK type the guess, GUESS marks it) → over (the word, or the last try
 * spent). NEW_GAME (any time) → a new secret of a level.
 */
export class FiveLettersLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
