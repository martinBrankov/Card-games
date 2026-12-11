import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { betStep, broke, canPlay, createContext, deal, decide, refill, type CaribbeanInput, type Step } from './moves';
import type { CaribbeanContext, CaribbeanEmitted, CaribbeanEvent, CaribbeanPhase } from './types';

interface Enqueue {
    assign(assigner: () => CaribbeanContext): void;
    emit(event: CaribbeanEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as CaribbeanInput,
        context: {} as CaribbeanContext,
        events: {} as CaribbeanEvent,
        emitted: {} as CaribbeanEmitted,
        tags: {} as CaribbeanPhase,
    },
    guards: {
        canPlay: ({ context }) => canPlay(context),
        broke: ({ context }) => broke(context),
    },
    actions: {
        deal: enqueueActions(({ context, event, enqueue }) => event.type === 'DEAL' && commit(enqueue, deal(context, event.deck))),
        denied: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'denied' })),
        raise: enqueueActions(({ context, enqueue }) => commit(enqueue, decide(context, true))),
        fold: enqueueActions(({ context, enqueue }) => commit(enqueue, decide(context, false))),
        betStep: enqueueActions(({ context, event, enqueue }) => event.type === 'BET_STEP' && commit(enqueue, betStep(context, event.step))),
        refill: enqueueActions(({ context, enqueue }) => commit(enqueue, refill(context))),
    },
}).createMachine({
    id: 'caribbean-poker',
    context: ({ input }) => createContext(input),
    initial: 'check',
    states: {
        check: { always: [{ guard: 'broke', target: 'broke' }, { target: 'betting' }] },
        betting: {
            tags: 'betting',
            on: {
                DEAL: [{ guard: 'canPlay', target: 'deciding', actions: 'deal' }, { actions: 'denied' }],
                BET_STEP: { actions: 'betStep' },
            },
        },
        deciding: {
            tags: 'deciding',
            on: { RAISE: { target: 'check', actions: 'raise' }, FOLD: { target: 'check', actions: 'fold' } },
        },
        broke: {
            tags: 'broke',
            on: { REFILL: { target: 'betting', actions: 'refill' }, BET_STEP: { actions: 'betStep' } },
        },
    },
});

/**
 * „Карибски покер“ as a state machine:
 *
 *   betting ─DEAL (the ante, five cards each)→ deciding ─RAISE / FOLD (settled)→ betting | broke ─REFILL→ betting
 */
export class CaribbeanLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
