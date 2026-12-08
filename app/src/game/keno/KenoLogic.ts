import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { betStep, broke, clearPicks, createContext, play, quick, refill, settle, toggle, type KenoInput, type Step } from './moves';
import type { KenoContext, KenoEmitted, KenoEvent, KenoPhase } from './types';

interface Enqueue {
    assign(assigner: () => KenoContext): void;
    emit(event: KenoEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as KenoInput,
        context: {} as KenoContext,
        events: {} as KenoEvent,
        emitted: {} as KenoEmitted,
        tags: {} as KenoPhase,
    },
    guards: {
        broke: ({ context }) => broke(context),
        canPlay: ({ context }) => context.picks.length > 0 && context.balance >= context.bet,
    },
    actions: {
        toggle: enqueueActions(({ context, event, enqueue }) => event.type === 'TOGGLE' && commit(enqueue, toggle(context, event.number))),
        quick: enqueueActions(({ context, event, enqueue }) => event.type === 'QUICK' && commit(enqueue, quick(context, event.numbers))),
        clear: enqueueActions(({ context, enqueue }) => commit(enqueue, clearPicks(context))),
        play: enqueueActions(({ context, event, enqueue }) => event.type === 'PLAY' && commit(enqueue, play(context, event.drawn))),
        settle: enqueueActions(({ context, enqueue }) => commit(enqueue, settle(context))),
        betStep: enqueueActions(({ context, event, enqueue }) => event.type === 'BET_STEP' && commit(enqueue, betStep(context, event.step))),
        refill: enqueueActions(({ context, enqueue }) => commit(enqueue, refill(context))),
        deny: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'denied', reason: context.picks.length ? 'balance' : 'noPicks' })),
    },
}).createMachine({
    id: 'keno',
    context: ({ input }) => createContext(input),
    initial: 'check',
    states: {
        check: { always: [{ guard: 'broke', target: 'broke' }, { target: 'picking' }] },
        picking: {
            tags: 'picking',
            on: {
                TOGGLE: { actions: 'toggle' },
                QUICK: { actions: 'quick' },
                CLEAR: { actions: 'clear' },
                BET_STEP: { actions: 'betStep' },
                PLAY: [{ guard: 'canPlay', target: 'drawing', actions: 'play' }, { actions: 'deny' }],
            },
        },
        drawing: {
            tags: 'drawing',
            on: { DONE: { target: 'check', actions: 'settle' } },
        },
        broke: {
            tags: 'broke',
            on: { TOGGLE: { actions: 'toggle' }, QUICK: { actions: 'quick' }, CLEAR: { actions: 'clear' }, REFILL: { target: 'check', actions: 'refill' } },
        },
    },
});

/**
 * „Кено“ as a state machine: picking (TOGGLE / QUICK / CLEAR numbers, BET_STEP) → PLAY (the bet leaves
 * the bank, the game's 20 balls are set) → drawing while the balls are shown (DONE pays the hits) →
 * picking with the same ticket, or broke (REFILL).
 */
export class KenoLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
