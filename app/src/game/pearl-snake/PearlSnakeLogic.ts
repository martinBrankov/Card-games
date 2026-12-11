import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, newGame, nextStage, retry, shoot, swap, tick, type PearlSnakeInput, type Step } from './moves';
import type { PearlSnakeContext, PearlSnakeEmitted, PearlSnakeEvent, PearlSnakePhase } from './types';

interface Enqueue {
    assign(assigner: () => PearlSnakeContext): void;
    emit(event: PearlSnakeEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as PearlSnakeInput,
        context: {} as PearlSnakeContext,
        events: {} as PearlSnakeEvent,
        emitted: {} as PearlSnakeEmitted,
        tags: {} as PearlSnakePhase,
    },
    guards: {
        cleared: ({ context }) => context.run.over === 'won',
        reached: ({ context }) => context.run.over === 'lost',
        swallowed: ({ context }) => context.run.pearls.length === 0,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'stage', stage: context.stage, track: context.run.track })),
        play: enqueueActions(({ event, enqueue }) => event.type === 'PLAY' && commit(enqueue, newGame(event.mode, event.seed))),
        tick: enqueueActions(({ context, event, enqueue }) => event.type === 'TICK' && commit(enqueue, tick(context, event.dt))),
        shoot: enqueueActions(({ context, event, enqueue }) => event.type === 'SHOOT' && commit(enqueue, shoot(context, event.angle))),
        swap: enqueueActions(({ context, enqueue }) => commit(enqueue, swap(context))),
        next: enqueueActions(({ context, enqueue }) => commit(enqueue, nextStage(context))),
        retry: enqueueActions(({ context, enqueue }) => commit(enqueue, retry(context))),
    },
}).createMachine({
    id: 'pearl-snake',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: {
        PLAY: { target: '.playing', actions: 'play' },
    },
    states: {
        playing: {
            tags: 'playing',
            always: [
                { guard: 'cleared', target: 'won' },
                { guard: 'reached', target: 'losing' },
            ],
            on: { TICK: { actions: 'tick' }, SHOOT: { actions: 'shoot' }, SWAP: { actions: 'swap' } },
        },
        losing: { tags: 'losing', always: { guard: 'swallowed', target: 'lost' }, on: { TICK: { actions: 'tick' } } },
        won: { tags: 'won', on: { NEXT: { target: 'playing', actions: 'next' } } },
        lost: { tags: 'lost', on: { RETRY: { target: 'playing', actions: 'retry' } } },
    },
});

/**
 * „Бисерна змия“ as a state machine: playing (the game sends TICK every frame, SHOOT and SWAP from the player)
 * → won when no pearl is left (NEXT: the next track, the points kept) or losing when the head reaches the treasure
 * (the snake slides into it on TICKs) → lost (RETRY: the same track again). PLAY starts a new game any time. The
 * snake, the shots and the pops are `snake.ts`.
 */
export class PearlSnakeLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
