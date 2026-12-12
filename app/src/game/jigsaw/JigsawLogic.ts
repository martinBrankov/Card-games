import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, drop, hint, newGame, scatter, toggleGhost, type JigsawInput, type Step } from './moves';
import type { JigsawContext, JigsawEmitted, JigsawEvent, JigsawPhase } from './types';

interface Enqueue {
    assign(assigner: () => JigsawContext): void;
    emit(event: JigsawEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as JigsawInput, context: {} as JigsawContext, events: {} as JigsawEvent, emitted: {} as JigsawEmitted, tags: {} as JigsawPhase },
    guards: { won: ({ context }) => context.won },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, picture: context.picture })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string; picture?: number }) => commit(enqueue, newGame(context, p.level, p.picture))),
        drop: enqueueActions(({ context, event, enqueue }) => event.type === 'DROP' && commit(enqueue, drop(context, event.piece, event.slot))),
        hint: enqueueActions(({ context, enqueue }) => commit(enqueue, hint(context))),
        scatter: enqueueActions(({ context, enqueue }) => commit(enqueue, scatter(context))),
        ghost: enqueueActions(({ context, enqueue }) => commit(enqueue, toggleGhost(context))),
    },
}).createMachine({
    id: 'jigsaw',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level, picture: event.picture }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'won', target: 'won' },
            on: { DROP: { actions: 'drop' }, HINT: { actions: 'hint' }, SCATTER: { actions: 'scatter' }, GHOST: { actions: 'ghost' } },
        },
        won: { tags: 'won' },
    },
});

/**
 * „Пъзел с парчета“: playing (DROP places a piece on its slot, HINT places one, SCATTER, GHOST) → won (every piece
 * placed). NEW_GAME (any time) → the next picture (or a given one) at a level.
 */
export class JigsawLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
