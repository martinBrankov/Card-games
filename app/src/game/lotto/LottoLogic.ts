import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { betStep, broke, clearPicks, createContext, play, quick, refill, settle, toggle, type LottoInput, type Step } from './moves';
import { PICKS } from './rules';
import type { LottoContext, LottoEmitted, LottoEvent, LottoPhase } from './types';

interface Enqueue {
    assign(assigner: () => LottoContext): void;
    emit(event: LottoEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as LottoInput,
        context: {} as LottoContext,
        events: {} as LottoEvent,
        emitted: {} as LottoEmitted,
        tags: {} as LottoPhase,
    },
    guards: {
        broke: ({ context }) => broke(context),
        canPlay: ({ context }) => context.picks.length === PICKS && context.balance >= context.bet,
    },
    actions: {
        toggle: enqueueActions(({ context, event, enqueue }) => event.type === 'TOGGLE' && commit(enqueue, toggle(context, event.number))),
        quick: enqueueActions(({ context, event, enqueue }) => event.type === 'QUICK' && commit(enqueue, quick(context, event.numbers))),
        clear: enqueueActions(({ context, enqueue }) => commit(enqueue, clearPicks(context))),
        play: enqueueActions(({ context, event, enqueue }) => event.type === 'PLAY' && commit(enqueue, play(context, event.drawn))),
        settle: enqueueActions(({ context, enqueue }) => commit(enqueue, settle(context))),
        betStep: enqueueActions(({ context, event, enqueue }) => event.type === 'BET_STEP' && commit(enqueue, betStep(context, event.step))),
        refill: enqueueActions(({ context, enqueue }) => commit(enqueue, refill(context))),
        deny: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'denied', reason: context.picks.length === PICKS ? 'balance' : 'notSix' })),
    },
}).createMachine({
    id: 'lotto',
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
 * „Лото 6 от 49“ as a state machine: picking (TOGGLE / QUICK / CLEAR numbers, BET_STEP) → PLAY with 6
 * numbers (the bet leaves the bank, the game's 6 balls and bonus are set) → drawing while the balls are
 * shown (DONE pays the prize) → picking with the same ticket, or broke (REFILL).
 */
export class LottoLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
