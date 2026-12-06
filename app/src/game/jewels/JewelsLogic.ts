import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, lost, startLevel, swap, won, type JewelsInput, type Step } from './moves';
import type { JewelsContext, JewelsEmitted, JewelsEvent, JewelsPhase } from './types';

interface Enqueue {
    assign(assigner: () => JewelsContext): void;
    emit(event: JewelsEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as JewelsInput,
        context: {} as JewelsContext,
        events: {} as JewelsEvent,
        emitted: {} as JewelsEmitted,
        tags: {} as JewelsPhase,
    },
    guards: {
        won: ({ context }) => won(context),
        lost: ({ context }) => lost(context),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', board: context.board, level: context.level, target: context.target, moves: context.movesLeft })),
        level: enqueueActions(({ context, enqueue }, p: { level: number }) => commit(enqueue, startLevel(context, p.level))),
        swap: enqueueActions(({ context, enqueue }, p: { a: number; b: number }) => commit(enqueue, swap(context, p.a, p.b))),
    },
}).createMachine({
    id: 'jewels',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: {
        NEW_GAME: { target: '.playing', actions: { type: 'level', params: () => ({ level: 1 }) } },
        RETRY: { target: '.playing', actions: { type: 'level', params: ({ context }) => ({ level: context.level }) } },
    },
    states: {
        playing: {
            tags: 'playing',
            on: { SWAP: { target: 'check', actions: { type: 'swap', params: ({ event }) => ({ a: event.a, b: event.b }) } } },
        },
        check: { always: [{ guard: 'won', target: 'won' }, { guard: 'lost', target: 'lost' }, { target: 'playing' }] },
        won: {
            tags: 'won',
            on: { NEXT: { target: 'playing', actions: { type: 'level', params: ({ context }) => ({ level: context.level + 1 }) } } },
        },
        lost: { tags: 'lost' },
    },
});

/**
 * „Скъпоценности“ as a state machine:
 *
 *   playing ─SWAP→ check → playing | won (score ≥ target) ─NEXT→ the next level | lost (no moves left)
 *   RETRY (any time) → the same level again;  NEW_GAME → level 1
 */
export class JewelsLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
