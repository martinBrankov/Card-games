import { setup, assign } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { fresh, act, tick, type Run, type Action } from './moves';
const machine = setup({
    types: {
        context: {} as Run,
        input: {} as { seed: number },
        events: {} as { type: 'input'; action: Action } | { type: 'frame'; dt: number } | { type: 'restart' },
    },
}).createMachine({
    id: 'forest-sprint',
    context: ({ input }) => fresh(input.seed),
    on: {
        input: { actions: assign(({ context, event }) => act(context, event.action)) },
        frame: { actions: assign(({ context, event }) => tick(context, event.dt)) },
        restart: { actions: assign(({ context }) => fresh(context.seed)) },
    },
});
export class SprintLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
