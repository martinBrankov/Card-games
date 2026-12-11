import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { betStep, broke, cash, createContext, guess, refill, start, type HiLoInput, type Step } from './moves';
import type { HiLoContext, HiLoEmitted, HiLoEvent, HiLoPhase } from './types';

interface Enqueue {
    assign(assigner: () => HiLoContext): void;
    emit(event: HiLoEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as HiLoInput,
        context: {} as HiLoContext,
        events: {} as HiLoEvent,
        emitted: {} as HiLoEmitted,
        tags: {} as HiLoPhase,
    },
    guards: {
        canStart: ({ context }) => context.balance >= context.bet,
        lost: ({ context }) => context.pot === 0,
        broke: ({ context }) => broke(context),
    },
    actions: {
        start: enqueueActions(({ context, event, enqueue }) => event.type === 'START' && commit(enqueue, start(context, event.card))),
        denied: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'denied' })),
        guess: enqueueActions(({ context, event, enqueue }) => event.type === 'GUESS' && commit(enqueue, guess(context, event.dir, event.next))),
        cash: enqueueActions(({ context, enqueue }) => commit(enqueue, cash(context))),
        betStep: enqueueActions(({ context, event, enqueue }) => event.type === 'BET_STEP' && commit(enqueue, betStep(context, event.step))),
        refill: enqueueActions(({ context, enqueue }) => commit(enqueue, refill(context))),
    },
}).createMachine({
    id: 'hi-lo',
    context: ({ input }) => createContext(input),
    initial: 'check',
    states: {
        check: { always: [{ guard: 'broke', target: 'broke' }, { target: 'idle' }] },
        idle: {
            tags: 'idle',
            on: {
                START: [{ guard: 'canStart', target: 'playing', actions: 'start' }, { actions: 'denied' }],
                BET_STEP: { actions: 'betStep' },
            },
        },
        playing: {
            tags: 'playing',
            on: {
                GUESS: { target: 'afterGuess', actions: 'guess' },
                CASH: { target: 'check', actions: 'cash' },
            },
        },
        afterGuess: { always: [{ guard: 'lost', target: 'check' }, { target: 'playing' }] },
        broke: {
            tags: 'broke',
            on: { REFILL: { target: 'idle', actions: 'refill' }, BET_STEP: { actions: 'betStep' } },
        },
    },
});

/**
 * „По-висока / по-ниска“ as a state machine:
 *
 *   idle ─START (the bet = the pot, a card up)→ playing ─GUESS→ playing (right / equal) | idle (wrong)
 *                                                ─CASH (the pot to the bank)→ idle  · no chips → broke ─REFILL→ idle
 */
export class HiLoLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
