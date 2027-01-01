import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { auto, createContext, drawCards, finish, hint, move, newGame, undo, type KlondikeInput, type Step } from './moves';
import { won } from './rules';
import type { KlondikeContext, KlondikeEmitted, KlondikeEvent, KlondikePhase } from './types';

interface Enqueue {
    assign(assigner: () => KlondikeContext): void;
    emit(event: KlondikeEmitted): void;
}

/** Apply a pure Step: new context + its announcements. */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as KlondikeInput,
        context: {} as KlondikeContext,
        events: {} as KlondikeEvent,
        emitted: {} as KlondikeEmitted,
        tags: {} as KlondikePhase,
    },
    guards: {
        won: ({ context }) => won(context.table),
        stuck: ({ context }) => context.stuck,
    },
    actions: {
        dealt: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'dealt' })),
        newGame: enqueueActions(({ context, event, enqueue }) => event.type === 'NEW' && commit(enqueue, newGame(context, event.mode, event.seed))),
        draw: enqueueActions(({ context, enqueue }) => commit(enqueue, drawCards(context))),
        move: enqueueActions(({ context, event, enqueue }) => event.type === 'MOVE' && commit(enqueue, move(context, { from: event.from, index: event.index, to: event.to }))),
        auto: enqueueActions(({ context, event, enqueue }) => event.type === 'AUTO' && commit(enqueue, auto(context, event.from, event.index))),
        undo: enqueueActions(({ context, enqueue }) => commit(enqueue, undo(context))),
        hint: enqueueActions(({ context, enqueue }) => commit(enqueue, hint(context))),
        finish: enqueueActions(({ context, enqueue }) => commit(enqueue, finish(context))),
    },
}).createMachine({
    id: 'klondike',
    context: ({ input }) => createContext(input),
    initial: 'check',
    entry: 'dealt',
    on: {
        NEW: { target: '.check', actions: 'newGame' },
        UNDO: { target: '.check', actions: 'undo' },
    },
    states: {
        check: {
            always: [{ guard: 'won', target: 'won' }, { guard: 'stuck', target: 'stuck' }, { target: 'playing' }],
        },
        playing: {
            tags: 'playing',
            on: {
                DRAW: { target: 'check', actions: 'draw' },
                MOVE: { target: 'check', actions: 'move' },
                AUTO: { target: 'check', actions: 'auto' },
                FINISH: { target: 'check', actions: 'finish' },
                HINT: { actions: 'hint' },
            },
        },
        /** No way on: „Върни“ or a new deal. */
        stuck: {
            tags: 'stuck',
        },
        won: {
            tags: 'won',
        },
    },
});

/**
 * „Клондайк“ as a state machine:
 *
 *   playing ─DRAW / MOVE / AUTO / FINISH→ check → playing | stuck | won ─NEW→ playing
 *     HINT shows a move; UNDO (anywhere) goes one step back; NEW deals again (one or three cards a turn)
 */
export class KlondikeLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
