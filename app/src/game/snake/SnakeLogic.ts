import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { commit } from '../base/step';
import { createContext, newGame, tick, turn, type SnakeInput } from './moves';
import type { SnakeContext, SnakeEmitted, SnakeEvent, SnakePhase } from './types';

const machine = setup({
    types: { input: {} as SnakeInput, context: {} as SnakeContext, events: {} as SnakeEvent, emitted: {} as SnakeEmitted, tags: {} as SnakePhase },
    guards: { over: ({ context }) => context.over },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        turn: enqueueActions(({ context, event, enqueue }) => event.type === 'TURN' && commit(enqueue, turn(context, event.dir))),
        tick: enqueueActions(({ context, enqueue }) => commit(enqueue, tick(context))),
    },
}).createMachine({
    id: 'snake',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'over', target: 'over' },
            on: { TURN: { actions: 'turn' }, TICK: { actions: 'tick' } },
        },
        over: { tags: 'over' },
    },
});

/**
 * „Змия“: playing (TURN by the player, TICK by the game's clock) → over (a wall, a stone or itself). NEW_GAME (any
 * time) → a new field of a level, waiting for the first turn.
 */
export class SnakeLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
