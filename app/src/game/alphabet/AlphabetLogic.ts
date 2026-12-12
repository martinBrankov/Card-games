import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { advance, choose, createContext, newRound, questionEvent, type AlphabetInput, type Step } from './moves';
import type { AlphabetContext, AlphabetEmitted, AlphabetEvent, AlphabetPhase } from './types';

interface Enqueue {
    assign(assigner: () => AlphabetContext): void;
    emit(event: AlphabetEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as AlphabetInput, context: {} as AlphabetContext, events: {} as AlphabetEvent, emitted: {} as AlphabetEmitted, tags: {} as AlphabetPhase },
    guards: { done: ({ context }) => context.done },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit(questionEvent(context))),
        newRound: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newRound(context, p.level))),
        choose: enqueueActions(({ context, event, enqueue }) => event.type === 'CHOOSE' && commit(enqueue, choose(context, event.index))),
        advance: enqueueActions(({ context, enqueue }) => commit(enqueue, advance(context))),
    },
}).createMachine({
    id: 'alphabet',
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

/** „Азбука“: playing (CHOOSE a tile; ADVANCE after a right one) → done (the round's last question); NEXT → a new round, NEW_GAME → a round of another age. */
export class AlphabetLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
