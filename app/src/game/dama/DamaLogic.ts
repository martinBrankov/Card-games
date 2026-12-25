import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { agreeDraw, botAcceptsDraw, botMoves, canMove, createContext, newGame, playerMoves, playersTurn, resign, timeLeft, timeout, type DamaInput, type Step } from './moves';
import type { DamaContext, DamaEmitted, DamaEvent, DamaPhase } from './types';

interface Enqueue {
    assign(assigner: () => DamaContext): void;
    emit(event: DamaEmitted): void;
}

/** Apply a pure Step: new context + its announcements. */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as DamaInput,
        context: {} as DamaContext,
        events: {} as DamaEvent,
        emitted: {} as DamaEmitted,
        tags: {} as DamaPhase,
    },

    delays: {
        /** The side to move runs out of time. */
        clock: ({ context }) => timeLeft(context, Date.now()),
        botThinks: ({ context }) => context.rules.botDelay,
    },

    guards: {
        over: ({ context }) => context.result !== null,
        playersTurn: ({ context }) => playersTurn(context),
        playerMayMove: ({ context, event }) => event.type === 'MOVE' && canMove(context, event.from, event.to),
        botAcceptsDraw: ({ context }) => botAcceptsDraw(context),
    },

    actions: {
        newGame: enqueueActions(({ context, enqueue }) => commit(enqueue, newGame(context, Date.now()))),
        playerMoves: enqueueActions(({ context, enqueue }, params: { from: number; to: number }) => commit(enqueue, playerMoves(context, params.from, params.to, Date.now()))),
        botMoves: enqueueActions(({ context, enqueue }) => commit(enqueue, botMoves(context, Date.now()))),
        timeout: enqueueActions(({ context, enqueue }) => commit(enqueue, timeout(context, Date.now()))),
        resign: enqueueActions(({ context, enqueue }) => commit(enqueue, resign(context, Date.now()))),
        agreeDraw: enqueueActions(({ context, enqueue }) => commit(enqueue, agreeDraw(context, Date.now()))),
        declineDraw: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'drawDeclined' })),
    },
}).createMachine({
    id: 'dama',
    context: ({ input }) => createContext(input),
    initial: 'starting',
    states: {
        starting: {
            entry: 'newGame',
            always: 'playing',
        },

        playing: {
            initial: 'next',
            on: {
                RESIGN: { target: 'over', actions: 'resign' },
                OFFER_DRAW: [{ guard: 'botAcceptsDraw', target: 'over', actions: 'agreeDraw' }, { actions: 'declineDraw' }],
            },
            states: {
                next: {
                    always: [{ guard: 'over', target: '#dama.over' }, { guard: 'playersTurn', target: 'playerTurn' }, { target: 'botTurn' }],
                },
                playerTurn: {
                    tags: 'playerTurn',
                    on: { MOVE: { guard: 'playerMayMove', target: 'next', actions: { type: 'playerMoves', params: ({ event }) => ({ from: event.from, to: event.to }) } } },
                    after: { clock: { target: '#dama.over', actions: 'timeout' } },
                },
                botTurn: {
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
 * Дама against the bot, as a state machine:
 *
 *   starting → playing: next → playerTurn (MOVE, or the clock runs out) | botTurn → next …
 *     (RESIGN / OFFER_DRAW any time while playing; the bot takes a draw when it is not ahead)
 *   → over (no pieces or no moves, threefold repetition, 15 king moves each without a capture,
 *     time, resignation, agreed draw) ─NEW_GAME→ starting
 *
 * The rules are pure functions in `rules.ts` / `moves.ts`; the bot is in `bot.ts`.
 */
export class DamaLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;

    /** The server's clock is not this device's: the turn began as long ago as the server says. */
    protected override keep(_own: DamaContext | null, next: DamaContext & { now?: number }): DamaContext {
        const { now, ...context } = next;
        return now === undefined ? next : { ...context, turnStartedAt: Date.now() - (now - next.turnStartedAt) };
    }
}
