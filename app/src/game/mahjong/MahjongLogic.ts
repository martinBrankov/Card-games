import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { cleared, createContext, hint, match, mayMatch, newGame, shuffle, stuck, undo, type MahjongInput, type Step } from './moves';
import type { MahjongContext, MahjongEmitted, MahjongEvent, MahjongPhase } from './types';

interface Enqueue {
    assign(assigner: () => MahjongContext): void;
    emit(event: MahjongEmitted): void;
}

/** Apply a pure Step: new context + its announcements. */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as MahjongInput,
        context: {} as MahjongContext,
        events: {} as MahjongEvent,
        emitted: {} as MahjongEmitted,
        tags: {} as MahjongPhase,
    },

    guards: {
        cleared: ({ context }) => cleared(context),
        stuck: ({ context }) => stuck(context),
        canMatch: ({ context, event }) => event.type === 'MATCH' && mayMatch(context, event.a, event.b),
        canUndo: ({ context }) => context.taken.length > 0,
    },

    actions: {
        newGame: enqueueActions(({ context, enqueue }) => commit(enqueue, newGame(context))),
        match: enqueueActions(({ context, enqueue }, params: { a: string; b: string }) => commit(enqueue, match(context, params.a, params.b))),
        undo: enqueueActions(({ context, enqueue }) => commit(enqueue, undo(context))),
        hint: enqueueActions(({ context, enqueue }) => commit(enqueue, hint(context))),
        shuffle: enqueueActions(({ context, enqueue }) => commit(enqueue, shuffle(context))),
    },
}).createMachine({
    id: 'mahjong',
    context: ({ input }) => createContext(input),
    initial: 'starting',
    states: {
        starting: {
            entry: 'newGame',
            always: 'check',
        },
        check: {
            always: [{ guard: 'cleared', target: 'won' }, { guard: 'stuck', target: 'stuck' }, { target: 'playing' }],
        },
        playing: {
            tags: 'playing',
            on: {
                MATCH: { guard: 'canMatch', target: 'check', actions: { type: 'match', params: ({ event }) => ({ a: event.a, b: event.b }) } },
                HINT: { actions: 'hint' },
                SHUFFLE: { target: 'check', actions: 'shuffle' },
                UNDO: { guard: 'canUndo', target: 'check', actions: 'undo' },
                NEW_GAME: 'starting',
            },
        },
        stuck: {
            tags: 'stuck',
            on: {
                SHUFFLE: { target: 'check', actions: 'shuffle' },
                UNDO: { guard: 'canUndo', target: 'check', actions: 'undo' },
                NEW_GAME: 'starting',
            },
        },
        won: {
            tags: 'won',
            on: {
                UNDO: { guard: 'canUndo', target: 'check', actions: 'undo' },
                NEW_GAME: 'starting',
            },
        },
    },
});

/**
 * „Маджонг“ (mahjong solitaire) as a state machine:
 *
 *   starting (a deal that can be cleared) → check → playing ─MATCH (two free matching tiles)→ check …
 *     HINT shows a pair, SHUFFLE mixes the faces left, UNDO puts the last pair back
 *   check → stuck (no pair left: SHUFFLE / UNDO / NEW_GAME) | won (table cleared) ─NEW_GAME→ starting
 */
export class MahjongLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
