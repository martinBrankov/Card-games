import { assign, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { fresh, tick, type Battle, type Controls } from './moves';

const machine = setup({
    types: {
        context: {} as Battle,
        events: {} as
            | { type: 'frame'; dt: number; input: Controls }
            | { type: 'pause' }
            | { type: 'restart' }
            | { type: 'confirm' },
    },
}).createMachine({
    id: 'tank-guard',
    context: () => fresh(),
    on: {
        frame: { actions: assign(({ context, event }) => tick(context, event.dt, event.input)) },
        restart: { actions: assign(() => fresh()) },
        pause: {
            actions: assign(({ context }) => ({
                sound: null,
                phase:
                    context.phase === 'active' || context.phase === 'ready'
                        ? ('pause' as const)
                        : context.phase === 'pause'
                          ? ('active' as const)
                          : context.phase,
            })),
        },
        confirm: {
            actions: assign(({ context }) =>
                context.phase === 'clear'
                    ? fresh(context.level + 1, context.score, Math.min(5, context.lives + 1))
                    : context.phase === 'lost'
                      ? fresh()
                      : { phase: context.phase === 'pause' ? ('active' as const) : context.phase, sound: null },
            ),
        },
    },
});
export class TankLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
