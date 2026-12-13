import { setup, assign } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { fresh, advance, input, type State, type Action } from './moves';
const machine = setup({
    types: {
        context: {} as State,
        input: {} as { seed: number },
        events: {} as { type: 'tick'; dt: number } | { type: 'action'; a: Action } | { type: 'restart'; seed: number },
    },
}).createMachine({
    id: 'samurai',
    context: ({ input }) => fresh(input.seed),
    on: {
        tick: { actions: assign(({ context, event }) => advance(context, event.dt)) },
        action: { actions: assign(({ context, event }) => input(context, event.a)) },
        restart: { actions: assign(({ event }) => fresh(event.seed)) },
    },
});
export class SamuraiLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
