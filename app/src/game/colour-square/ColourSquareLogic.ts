import { setup, assign } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import type { SquareContext, SquareEvent, SquarePhase } from './types';
import { book } from './book';
import { change, start } from './moves';
const machine = setup({
    types: { input: {} as { index: number }, context: {} as SquareContext, events: {} as SquareEvent, tags: {} as SquarePhase },
    actions: { apply: assign(({ context, event }) => change(context, event)) },
}).createMachine({
    id: 'colour-square',
    initial: 'playing',
    context: ({ input }) => start(input.index),
    on: { NEW_GAME: { guard: ({ event }) => Number.isInteger(event.index) && !!book[event.index], target: '.playing', actions: 'apply' } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: ({ context }) => context.won, target: 'won' },
            on: {
                MOVE: { actions: 'apply' },
                TURN: { actions: 'apply' },
                FLIP: { actions: 'apply' },
                HINT: { actions: 'apply' },
                RESET: { actions: 'apply' },
            },
        },
        won: { tags: 'won' },
    },
});
export class ColourSquareLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
