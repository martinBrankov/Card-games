import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { commit } from '../base/step';
import { betStep, broke, clear, createContext, refill, roll, toggle, type SicBoInput } from './moves';
import type { SicBoContext, SicBoEmitted, SicBoEvent, SicBoPhase } from './types';

const machine = setup({
    types: {
        input: {} as SicBoInput,
        context: {} as SicBoContext,
        events: {} as SicBoEvent,
        emitted: {} as SicBoEmitted,
        tags: {} as SicBoPhase,
    },
    guards: {
        broke: ({ context }) => broke(context),
    },
    actions: {
        toggle: enqueueActions(({ context, event, enqueue }) => event.type === 'TOGGLE' && commit(enqueue, toggle(context, event.bet))),
        clear: enqueueActions(({ context, enqueue }) => commit(enqueue, clear(context))),
        roll: enqueueActions(({ context, event, enqueue }) => event.type === 'ROLL' && commit(enqueue, roll(context, event.dice))),
        betStep: enqueueActions(({ context, event, enqueue }) => event.type === 'BET_STEP' && commit(enqueue, betStep(context, event.step))),
        refill: enqueueActions(({ context, enqueue }) => commit(enqueue, refill(context))),
    },
}).createMachine({
    id: 'sic-bo',
    context: ({ input }) => createContext(input),
    initial: 'check',
    states: {
        check: { always: [{ guard: 'broke', target: 'broke' }, { target: 'betting' }] },
        betting: {
            tags: 'betting',
            on: {
                TOGGLE: { actions: 'toggle' },
                CLEAR: { actions: 'clear' },
                ROLL: { target: 'check', actions: 'roll' },
                BET_STEP: { actions: 'betStep' },
            },
        },
        broke: {
            tags: 'broke',
            on: { REFILL: { target: 'check', actions: 'refill' }, BET_STEP: { actions: 'betStep' }, TOGGLE: { actions: 'toggle' } },
        },
    },
});

/**
 * „Сик бо“ as a state machine:
 *
 *   betting (bets on / off, the stake size) ─ROLL (three dice, paid)→ betting | broke ─REFILL→ betting
 */
export class SicBoLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
