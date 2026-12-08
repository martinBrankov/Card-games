import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { broke, chipStep, clear, createContext, place, rebet, refill, settle, spin, staked, type RouletteInput, type Step } from './moves';
import type { RouletteContext, RouletteEmitted, RouletteEvent, RoulettePhase } from './types';

interface Enqueue {
    assign(assigner: () => RouletteContext): void;
    emit(event: RouletteEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as RouletteInput,
        context: {} as RouletteContext,
        events: {} as RouletteEvent,
        emitted: {} as RouletteEmitted,
        tags: {} as RoulettePhase,
    },
    guards: {
        broke: ({ context }) => broke(context),
        hasBets: ({ context }) => staked(context.bets) > 0,
    },
    actions: {
        place: enqueueActions(({ context, event, enqueue }) => event.type === 'PLACE' && commit(enqueue, place(context, event.spot))),
        clear: enqueueActions(({ context, enqueue }) => commit(enqueue, clear(context))),
        rebet: enqueueActions(({ context, enqueue }) => commit(enqueue, rebet(context))),
        chipStep: enqueueActions(({ context, event, enqueue }) => event.type === 'CHIP_STEP' && commit(enqueue, chipStep(context, event.step))),
        spin: enqueueActions(({ context, event, enqueue }) => event.type === 'SPIN' && commit(enqueue, spin(context, event.roll))),
        settle: enqueueActions(({ context, enqueue }) => commit(enqueue, settle(context))),
        refill: enqueueActions(({ context, enqueue }) => commit(enqueue, refill(context))),
        empty: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'denied', reason: 'empty' })),
    },
}).createMachine({
    id: 'roulette',
    context: ({ input }) => createContext(input),
    initial: 'check',
    on: { CHIP_STEP: { actions: 'chipStep' } },
    states: {
        check: { always: [{ guard: 'broke', target: 'broke' }, { target: 'betting' }] },
        betting: {
            tags: 'betting',
            on: {
                PLACE: { actions: 'place' },
                CLEAR: { target: 'check', actions: 'clear' },
                REBET: { actions: 'rebet' },
                SPIN: [{ guard: 'hasBets', target: 'spinning', actions: 'spin' }, { actions: 'empty' }],
            },
        },
        spinning: {
            tags: 'spinning',
            on: { SETTLED: { target: 'check', actions: 'settle' } },
        },
        broke: {
            tags: 'broke',
            on: { REFILL: { target: 'check', actions: 'refill' } },
        },
    },
});

/**
 * „Рулетка“ as a state machine: betting (PLACE chips, CLEAR, REBET, CHIP_STEP) → SPIN (the roll picks the
 * number) → spinning until the ball rests (SETTLED pays and clears the table) → betting, or broke (REFILL).
 */
export class RouletteLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
