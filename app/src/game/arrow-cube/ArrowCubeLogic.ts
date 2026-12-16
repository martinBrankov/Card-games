import { assign, setup } from 'xstate';
import { change, start, type CubeState, type CubeEvent } from './moves';
import { GameLogic } from '../base/GameLogic';

const machine = setup({
    types: { input: {} as { level: number }, context: {} as CubeState, events: {} as CubeEvent },
    actions: { apply: assign(({ context, event }) => change(context, event)) },
}).createMachine({
    id: 'arrow-cube',
    initial: 'playing',
    context: ({ input }) => start(input.level),
    on: { restart: { target: '.playing', actions: 'apply' } },
    states: {
        playing: {
            always: { guard: ({ context }) => context.remaining === 0, target: 'won' },
            on: { tap: { actions: 'apply' }, hint: { actions: 'apply' } },
        },
        won: { on: { next: { target: 'playing', actions: 'apply' } } },
    },
});

/** One-way play loop with a separate completed state. */
export class ArrowCubeLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
