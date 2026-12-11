import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { allFound, createContext, hint, newGame, pick, type Step, type WordSearchInput } from './moves';
import type { WordSearchContext, WordSearchEmitted, WordSearchEvent, WordSearchPhase } from './types';

interface Enqueue {
    assign(assigner: () => WordSearchContext): void;
    emit(event: WordSearchEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as WordSearchInput, context: {} as WordSearchContext, events: {} as WordSearchEvent, emitted: {} as WordSearchEmitted, tags: {} as WordSearchPhase },
    guards: { won: ({ context }) => allFound(context) },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, size: context.size, theme: context.theme })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        pick: enqueueActions(({ context, event, enqueue }) => event.type === 'PICK' && commit(enqueue, pick(context, event.from, event.to))),
        hint: enqueueActions(({ context, enqueue }) => commit(enqueue, hint(context))),
    },
}).createMachine({
    id: 'word-search',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: { tags: 'playing', always: { guard: 'won', target: 'won' }, on: { PICK: { actions: 'pick' }, HINT: { actions: 'hint' } } },
        won: { tags: 'won' },
    },
});

/**
 * „Търсене на думи“:  playing (PICK a line – a word found or not –, HINT shows a word's first letter) → won
 * (every word found). NEW_GAME (any time) → a new grid of a random theme.
 */
export class WordSearchLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
