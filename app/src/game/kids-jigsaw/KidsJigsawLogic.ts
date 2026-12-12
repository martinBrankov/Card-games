import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, drop, nextPicture, type KidsJigsawInput, type Step } from './moves';
import type { KidsJigsawContext, KidsJigsawEmitted, KidsJigsawEvent, KidsJigsawPhase } from './types';

interface Enqueue {
    assign(assigner: () => KidsJigsawContext): void;
    emit(event: KidsJigsawEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as KidsJigsawInput, context: {} as KidsJigsawContext, events: {} as KidsJigsawEvent, emitted: {} as KidsJigsawEmitted, tags: {} as KidsJigsawPhase },
    guards: { done: ({ context }) => context.done },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, picture: context.picture })),
        next: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, nextPicture(context, p.level))),
        drop: enqueueActions(({ context, event, enqueue }) => event.type === 'DROP' && commit(enqueue, drop(context, event.piece, event.slot))),
    },
}).createMachine({
    id: 'kids-jigsaw',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: {
        NEW_GAME: { target: '.playing', actions: { type: 'next', params: ({ event }) => ({ level: event.level }) } },
        NEXT: { target: '.playing', actions: { type: 'next', params: ({ context }) => ({ level: context.level }) } },
    },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'done', target: 'done' },
            on: { DROP: { actions: 'drop' } },
        },
        done: { tags: 'done' },
    },
});

/** „Пъзел от 4–9 парчета“: playing (DROP) → done (every piece placed); NEXT / NEW_GAME → the next picture (of an age). */
export class KidsJigsawLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
