import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { betStep, broke, createContext, deal, draw, refill, type Step, type VideoPokerInput } from './moves';
import type { VideoPokerContext, VideoPokerEmitted, VideoPokerEvent, VideoPokerPhase } from './types';

interface Enqueue {
    assign(assigner: () => VideoPokerContext): void;
    emit(event: VideoPokerEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as VideoPokerInput,
        context: {} as VideoPokerContext,
        events: {} as VideoPokerEvent,
        emitted: {} as VideoPokerEmitted,
        tags: {} as VideoPokerPhase,
    },
    guards: {
        canDeal: ({ context }) => context.balance >= context.bet,
        broke: ({ context }) => broke(context),
    },
    actions: {
        deal: enqueueActions(({ context, event, enqueue }) => event.type === 'DEAL' && commit(enqueue, deal(context, event.deck))),
        denied: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'denied' })),
        draw: enqueueActions(({ context, event, enqueue }) => event.type === 'DRAW' && commit(enqueue, draw(context, event.held))),
        betStep: enqueueActions(({ context, event, enqueue }) => event.type === 'BET_STEP' && commit(enqueue, betStep(context, event.step))),
        refill: enqueueActions(({ context, enqueue }) => commit(enqueue, refill(context))),
    },
}).createMachine({
    id: 'video-poker',
    context: ({ input }) => createContext(input),
    initial: 'check',
    states: {
        check: { always: [{ guard: 'broke', target: 'broke' }, { target: 'betting' }] },
        betting: {
            tags: 'betting',
            on: {
                DEAL: [{ guard: 'canDeal', target: 'holding', actions: 'deal' }, { actions: 'denied' }],
                BET_STEP: { actions: 'betStep' },
            },
        },
        holding: {
            tags: 'holding',
            on: { DRAW: { target: 'check', actions: 'draw' } },
        },
        broke: {
            tags: 'broke',
            on: { REFILL: { target: 'betting', actions: 'refill' }, BET_STEP: { actions: 'betStep' } },
        },
    },
});

/**
 * „Видео покер“ as a state machine:
 *
 *   betting ─DEAL (the bet paid, five cards)→ holding ─DRAW (the rest replaced, paid)→ betting | broke ─REFILL→ betting
 */
export class VideoPokerLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
