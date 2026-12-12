import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { advance, choose, createContext, newRound, questionEvent, type CountingInput, type Step } from './moves';
import type { CountingContext, CountingEmitted, CountingEvent, CountingPhase } from './types';

interface Enqueue {
    assign(assigner: () => CountingContext): void;
    emit(event: CountingEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as CountingInput, context: {} as CountingContext, events: {} as CountingEvent, emitted: {} as CountingEmitted, tags: {} as CountingPhase },
    guards: { done: ({ context }) => context.done },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit(questionEvent(context))),
        newRound: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newRound(context, p.level))),
        choose: enqueueActions(({ context, event, enqueue }) => event.type === 'CHOOSE' && commit(enqueue, choose(context, event.index))),
        advance: enqueueActions(({ context, enqueue }) => commit(enqueue, advance(context))),
    },
}).createMachine({
    id: 'counting',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: {
        NEW_GAME: { target: '.playing', actions: { type: 'newRound', params: ({ event }) => ({ level: event.level }) } },
        NEXT: { target: '.playing', actions: { type: 'newRound', params: ({ context }) => ({ level: context.level }) } },
    },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'done', target: 'done' },
            on: { CHOOSE: { actions: 'choose' }, ADVANCE: { actions: 'advance' } },
        },
        done: { tags: 'done' },
    },
});

/** „Броене“: playing (CHOOSE a number; ADVANCE after the right one) → done (the round's last question); NEXT → a new round, NEW_GAME → a round of another age. */
export class CountingLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
