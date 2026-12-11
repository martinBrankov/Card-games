import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { check, createContext, erase, newGame, reveal, solved, type, type CrosswordInput, type Step } from './moves';
import type { CrosswordContext, CrosswordEmitted, CrosswordEvent, CrosswordPhase } from './types';

interface Enqueue {
    assign(assigner: () => CrosswordContext): void;
    emit(event: CrosswordEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as CrosswordInput, context: {} as CrosswordContext, events: {} as CrosswordEvent, emitted: {} as CrosswordEmitted, tags: {} as CrosswordPhase },
    guards: { won: ({ context }) => solved(context) },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, size: context.size })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        type: enqueueActions(({ context, event, enqueue }) => event.type === 'TYPE' && commit(enqueue, type(context, event.cell, event.letter))),
        erase: enqueueActions(({ context, event, enqueue }) => event.type === 'ERASE' && commit(enqueue, erase(context, event.cell))),
        reveal: enqueueActions(({ context, event, enqueue }) => event.type === 'REVEAL' && commit(enqueue, reveal(context, event.cells))),
        check: enqueueActions(({ context, enqueue }) => commit(enqueue, check(context))),
    },
}).createMachine({
    id: 'crossword',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'won', target: 'won' },
            on: { TYPE: { actions: 'type' }, ERASE: { actions: 'erase' }, REVEAL: { actions: 'reveal' }, CHECK: { actions: 'check' } },
        },
        won: { tags: 'won' },
    },
});

/**
 * „Кръстословица“:  playing (TYPE / ERASE letters, REVEAL a letter of the chosen word, CHECK marks wrong ones)
 * → won (every square right). NEW_GAME (any time) → a new crossword of a level.
 */
export class CrosswordLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
