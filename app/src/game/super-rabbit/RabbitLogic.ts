import { assign, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { fresh, hold, pause, press, tick, type Held, type Press, type Run } from './moves';

const machine = setup({
    types: {
        context: {} as Run,
        events: {} as { type: 'restore'; run: Run } | { type: 'hold'; held: Held } | { type: 'press'; key: Press } | { type: 'frame'; dt: number } | { type: 'pause' } | { type: 'restart' } | { type: 'next' },
    },
}).createMachine({
    id: 'super-rabbit',
    context: () => fresh(),
    on: {
        hold: { actions: assign(({ context, event }) => hold(context, event.held)) },
        press: { actions: assign(({ context, event }) => press(context, event.key)) },
        frame: { actions: assign(({ context, event }) => tick(context, event.dt)) },
        pause: { actions: assign(({ context }) => pause(context)) },
        restore: { actions: assign(({ event }) => event.run) },
        restart: { actions: assign(({ context }) => ({ ...fresh(context.level, context.testing), completed: context.completed })) },
        next: { guard: ({ context }) => context.phase === 'won', actions: assign(({ context }) => ({
            ...fresh(Math.min(5, context.level + 1), context.testing), mapOpen: true, completed: Math.max(context.completed,context.level),
        })) },
    },
});

/** The run through the forest as a state machine; the rules are in moves.ts. */
export class RabbitLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
