import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, guess, lost, newWord, won, type HangmanInput, type Step } from './moves';
import { isLetter } from './rules';
import type { HangmanContext, HangmanEmitted, HangmanEvent, HangmanPhase } from './types';

/** The machine keeps the word lists of its input, for the next words. */
interface Ctx extends HangmanContext {
    words: Record<string, readonly string[]>;
}

interface Enqueue {
    assign(assigner: () => Ctx): void;
    emit(event: HangmanEmitted): void;
}

const strip = ({ words: _words, ...ctx }: Ctx): HangmanContext => ctx;

/** Apply a pure Step (the word lists stay). */
function commit(enqueue: Enqueue, context: Ctx, step: Step): void {
    enqueue.assign(() => ({ ...step.context, words: context.words }));
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as HangmanInput,
        context: {} as Ctx,
        events: {} as HangmanEvent,
        emitted: {} as HangmanEmitted,
        tags: {} as HangmanPhase,
    },
    guards: {
        won: ({ context }) => won(context),
        lost: ({ context }) => lost(context),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', category: context.category, length: [...context.word].filter(isLetter).length })),
        next: enqueueActions(({ context, enqueue }) => commit(enqueue, context, newWord(strip(context), context.words))),
        guess: enqueueActions(({ context, enqueue }, p: { letter: string }) => commit(enqueue, context, guess(strip(context), p.letter))),
    },
}).createMachine({
    id: 'hangman',
    context: ({ input }) => ({ ...createContext(input), words: input.words }),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: 'next' } },
    states: {
        playing: {
            tags: 'playing',
            on: { GUESS: { target: 'check', actions: { type: 'guess', params: ({ event }) => ({ letter: event.letter }) } } },
        },
        check: { always: [{ guard: 'won', target: 'won' }, { guard: 'lost', target: 'lost' }, { target: 'playing' }] },
        won: { tags: 'won' },
        lost: { tags: 'lost' },
    },
});

/**
 * „Бесеница“ as a state machine:  playing ─GUESS→ check → playing | won (every letter found) |
 * lost (the figure is complete);  NEW_GAME (any time) → the next word.
 */
export class HangmanLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
