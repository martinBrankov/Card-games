import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { advance, choose, createContext, newRound, questionEvent, type AnimalSoundsInput, type Step } from './moves';
import type { AnimalSoundsContext, AnimalSoundsEmitted, AnimalSoundsEvent, AnimalSoundsPhase } from './types';

interface Enqueue {
    assign(assigner: () => AnimalSoundsContext): void;
    emit(event: AnimalSoundsEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as AnimalSoundsInput, context: {} as AnimalSoundsContext, events: {} as AnimalSoundsEvent, emitted: {} as AnimalSoundsEmitted, tags: {} as AnimalSoundsPhase },
    guards: { done: ({ context }) => context.done },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit(questionEvent(context))),
        newRound: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newRound(context, p.level))),
        choose: enqueueActions(({ context, event, enqueue }) => event.type === 'CHOOSE' && commit(enqueue, choose(context, event.index))),
        advance: enqueueActions(({ context, enqueue }) => commit(enqueue, advance(context))),
    },
}).createMachine({
    id: 'animal-sounds',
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

/** „Звуци на животни“: playing (CHOOSE a card; ADVANCE after the right one) → done (the round's last question); NEXT → a new round, NEW_GAME → a round of another age. */
export class AnimalSoundsLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
