import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botMove, botPause, canMove, createContext, humansTurn, move, newGame, roll, rollDie, type LudoInput, type Step } from './moves';
import type { LudoContext, LudoEmitted, LudoEvent, LudoPhase } from './types';

interface Enqueue {
    assign(assigner: () => LudoContext): void;
    emit(event: LudoEmitted): void;
}

/** Apply a pure Step: new context + its announcements. */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as LudoInput,
        context: {} as LudoContext,
        events: {} as LudoEvent,
        emitted: {} as LudoEmitted,
        tags: {} as LudoPhase,
    },

    delays: {
        botThinks: ({ context }) => botPause(context),
    },

    guards: {
        over: ({ context }) => context.winner !== null,
        humansTurn: ({ context }) => humansTurn(context),
        rolled: ({ context }) => context.dice !== null,
        playerMayMove: ({ context, event }) => event.type === 'MOVE' && canMove(context, event.piece),
    },

    actions: {
        newGame: enqueueActions(({ context, enqueue }) => commit(enqueue, newGame(context))),
        roll: enqueueActions(({ context, enqueue }) => commit(enqueue, roll(context, rollDie()))),
        playerMoves: enqueueActions(({ context, enqueue }, params: { piece: number }) => commit(enqueue, move(context, params.piece))),
        botMoves: enqueueActions(({ context, enqueue }) => commit(enqueue, botMove(context))),
    },
}).createMachine({
    id: 'ludo',
    context: ({ input }) => createContext(input),
    initial: 'starting',
    states: {
        starting: {
            entry: 'newGame',
            always: 'playing',
        },

        playing: {
            initial: 'next',
            states: {
                next: {
                    always: [
                        { guard: 'over', target: '#ludo.over' },
                        { guard: 'humansTurn', target: 'playerRoll' },
                        { target: 'botRoll' },
                    ],
                },
                playerRoll: {
                    tags: 'playerRoll',
                    on: { ROLL: { target: 'afterRoll', actions: 'roll' } },
                },
                botRoll: {
                    tags: 'botTurn',
                    after: { botThinks: { target: 'afterRoll', actions: 'roll' } },
                },
                afterRoll: {
                    always: [
                        { guard: 'rolled', target: 'choose' },
                        { target: 'next' },
                    ],
                },
                choose: {
                    always: [{ guard: 'humansTurn', target: 'playerMove' }, { target: 'botMove' }],
                },
                playerMove: {
                    tags: 'playerMove',
                    on: { MOVE: { guard: 'playerMayMove', target: 'next', actions: { type: 'playerMoves', params: ({ event }) => ({ piece: event.piece }) } } },
                },
                botMove: {
                    tags: 'botTurn',
                    after: { botThinks: { target: 'next', actions: 'botMoves' } },
                },
            },
        },

        over: {
            tags: 'over',
            on: { NEW_GAME: 'starting' },
        },
    },
});

/**
 * „Не се сърди, човече“ against three bots, as a state machine:
 *
 *   starting → playing: next → playerRoll (ROLL) | botRoll (after a pause)
 *     → afterRoll: a move to make → playerMove (MOVE a piece) | botMove → next
 *                  no move → next (same player again after a 6 or while only a 6 helps, else the next one)
 *   → over (someone has all four home) ─NEW_GAME→ starting
 *
 * The rules are pure functions in `rules.ts` / `moves.ts`; the bots are in `bot.ts`.
 */
export class LudoLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
