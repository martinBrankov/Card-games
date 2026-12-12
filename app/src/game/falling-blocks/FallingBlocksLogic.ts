import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, down, drop, left, newGame, right, tick, turn, type FallingBlocksInput, type Step } from './moves';
import type { FallingBlocksContext, FallingBlocksEmitted, FallingBlocksEvent, FallingBlocksPhase } from './types';

interface Enqueue {
    assign(assigner: () => FallingBlocksContext): void;
    emit(event: FallingBlocksEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as FallingBlocksInput, context: {} as FallingBlocksContext, events: {} as FallingBlocksEvent, emitted: {} as FallingBlocksEmitted, tags: {} as FallingBlocksPhase },
    guards: { over: ({ context }) => context.over },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        left: enqueueActions(({ context, enqueue }) => commit(enqueue, left(context))),
        right: enqueueActions(({ context, enqueue }) => commit(enqueue, right(context))),
        turn: enqueueActions(({ context, enqueue }) => commit(enqueue, turn(context))),
        down: enqueueActions(({ context, enqueue }) => commit(enqueue, down(context))),
        drop: enqueueActions(({ context, enqueue }) => commit(enqueue, drop(context))),
        tick: enqueueActions(({ context, enqueue }) => commit(enqueue, tick(context))),
    },
}).createMachine({
    id: 'falling-blocks',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'over', target: 'over' },
            on: { LEFT: { actions: 'left' }, RIGHT: { actions: 'right' }, TURN: { actions: 'turn' }, DOWN: { actions: 'down' }, DROP: { actions: 'drop' }, TICK: { actions: 'tick' } },
        },
        over: { tags: 'over' },
    },
});

/**
 * „Падащи блокчета“: playing (LEFT / RIGHT / TURN / DOWN / DROP by the player, TICK by the game's clock) → over
 * (a new piece does not fit). NEW_GAME (any time) → an empty well of a level.
 */
export class FallingBlocksLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
