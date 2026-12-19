import { assign, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { fresh, step } from './moves';
import type { Input, State } from './types';

/** The game as a machine: every display frame is an event with the controls; a new game starts on new islands. */
const machine = setup({
    types: {
        context: {} as State,
        input: {} as number,
        events: {} as { type: 'frame'; input: Input; dt: number } | { type: 'restart'; seed: number },
    },
}).createMachine({
    id: 'sky-bridges',
    context: ({ input }) => fresh(input),
    on: {
        frame: { actions: assign(({ context, event }) => step(context, event.input, event.dt)) },
        restart: { actions: assign(({ event }) => fresh(event.seed)) },
    },
});

export class SkyBridgesLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
