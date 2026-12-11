import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { betStep, broke, createContext, refill, roll, toggle, type CrapsInput, type Step } from './moves';
import type { CrapsContext, CrapsEmitted, CrapsEvent, CrapsPhase } from './types';

interface Enqueue {
    assign(assigner: () => CrapsContext): void;
    emit(event: CrapsEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as CrapsInput,
        context: {} as CrapsContext,
        events: {} as CrapsEvent,
        emitted: {} as CrapsEmitted,
        tags: {} as CrapsPhase,
    },
    guards: {
        broke: ({ context }) => broke(context),
        hasPoint: ({ context }) => context.point !== null,
        noPoint: ({ context }) => context.point === null,
    },
    actions: {
        toggle: enqueueActions(({ context, event, enqueue }) => event.type === 'TOGGLE' && commit(enqueue, toggle(context, event.bet))),
        roll: enqueueActions(({ context, event, enqueue }) => event.type === 'ROLL' && commit(enqueue, roll(context, event.dice))),
        betStep: enqueueActions(({ context, event, enqueue }) => event.type === 'BET_STEP' && commit(enqueue, betStep(context, event.step))),
        refill: enqueueActions(({ context, enqueue }) => commit(enqueue, refill(context))),
    },
}).createMachine({
    id: 'craps',
    context: ({ input }) => createContext(input),
    initial: 'check',
    states: {
        check: { always: [{ guard: 'broke', target: 'broke' }, { guard: 'hasPoint', target: 'point' }, { target: 'comeOut' }] },
        comeOut: {
            tags: 'comeOut',
            on: {
                TOGGLE: { target: 'check', actions: 'toggle' },
                ROLL: { target: 'check', actions: 'roll' },
                BET_STEP: { guard: 'noPoint', actions: 'betStep' },
            },
        },
        point: {
            tags: 'point',
            on: { TOGGLE: { target: 'check', actions: 'toggle' }, ROLL: { target: 'check', actions: 'roll' } },
        },
        broke: {
            tags: 'broke',
            on: { REFILL: { target: 'check', actions: 'refill' }, BET_STEP: { actions: 'betStep' } },
        },
    },
});

/**
 * „Зарове“ as a state machine:
 *
 *   comeOut (bets on / off) ─ROLL→ comeOut (7 / 11 / 2 / 3 / 12) | point ─ROLL→ point … | comeOut (the point or a 7)
 *   no chips and no bet on the table → broke ─REFILL→ comeOut
 */
export class CrapsLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
