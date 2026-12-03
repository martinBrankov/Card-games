import { assign, enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { act, advanceStage, botTurn, canDraw, createContext, draw, legalBets, resetGame, settle, startHand, turnOf, type PokerInput, type Step } from './moves';
import type { PokerContext, PokerEmitted, PokerEvent, PokerPhase } from './types';

export type { PokerInput };

/** The bits of XState's `enqueue` that a Step needs. */
interface Enqueue {
    assign(assigner: () => PokerContext): void;
    emit(event: PokerEmitted): void;
}

/** Apply a pure Step: new context + its announcements (the context goes in through a function so XState does not call `shuffle` as an assigner). */
function commit(enqueue: Enqueue, step: Step | null): void {
    if (!step) return;
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const YOU = 'you';

const pokerMachine = setup({
    types: {
        input: {} as PokerInput,
        context: {} as PokerContext,
        events: {} as PokerEvent,
        emitted: {} as PokerEmitted,
        tags: {} as PokerPhase,
    },

    delays: {
        bot: ({ context }) => context.rules.botDelay,
        result: ({ context }) => context.rules.resultDelay,
        deal: ({ context }) => context.rules.dealDelay,
    },

    guards: {
        oneLeft: ({ context }) => context.active.length === 1,
        atShowdown: ({ context }) => context.stage === 'showdown',
        stageDone: ({ context }) => context.pending.length === 0,
        botsTurn: ({ context }) => turnOf(context) !== null && turnOf(context) !== YOU,
        canBet: ({ context, event }) => event.type === 'BET' && legalBets(context, YOU).some((o) => o.kind === event.kind),
        canSwap: ({ context, event }) => event.type === 'DRAW' && canDraw(context, YOU, event.discard),
        gameEnds: ({ context }) => context.gameWinner !== null,
        gameGoes: ({ context }) => context.gameWinner === null,
        isDrawStage: ({ context }) => context.stage === 'draw',
    },

    actions: {
        startHand: enqueueActions(({ context, enqueue }) => commit(enqueue, startHand(context))),
        advanceStage: enqueueActions(({ context, enqueue }) => commit(enqueue, advanceStage(context))),
        playerBet: enqueueActions(({ context, event, enqueue }) => event.type === 'BET' && commit(enqueue, act(context, YOU, event.kind))),
        playerDraw: enqueueActions(({ context, event, enqueue }) => event.type === 'DRAW' && commit(enqueue, draw(context, YOU, event.discard))),
        botTurn: enqueueActions(({ context, enqueue }) => commit(enqueue, botTurn(context))),
        settle: enqueueActions(({ context, enqueue }) => commit(enqueue, settle(context))),
        resetGame: enqueueActions(({ context, enqueue }) => commit(enqueue, resetGame(context))),
        clearHand: assign({ result: null }),
    },
}).createMachine({
    id: 'poker',
    context: ({ input }) => createContext(input),
    initial: 'dealing',
    states: {
        dealing: {
            entry: 'startHand',
            after: { deal: 'advancing' },
        },

        /** Decides who acts next, or ends the stage / the hand. Passes straight through. */
        advancing: {
            always: [
                { guard: 'oneLeft', target: 'settling' },
                { guard: 'atShowdown', target: 'settling' },
                { guard: 'stageDone', target: 'advancing', reenter: true, actions: 'advanceStage' },
                { guard: 'botsTurn', target: 'botTurn' },
                { guard: 'isDrawStage', target: 'playerDraws' },
                { target: 'playerBets' },
            ],
        },

        botTurn: {
            tags: 'betting',
            after: { bot: { target: 'advancing', actions: 'botTurn' } },
        },

        playerBets: {
            tags: 'betting',
            on: { BET: { guard: 'canBet', target: 'advancing', actions: 'playerBet' } },
        },

        playerDraws: {
            tags: 'drawing',
            on: { DRAW: { guard: 'canSwap', target: 'advancing', actions: 'playerDraw' } },
        },

        settling: {
            tags: 'handOver',
            entry: 'settle',
            after: { result: { guard: 'gameEnds', target: 'gameOver' } },
            on: { NEXT_HAND: { guard: 'gameGoes', target: 'dealing', actions: 'clearHand' } },
        },

        gameOver: {
            tags: 'gameOver',
            on: { NEW_GAME: { target: 'dealing', actions: 'resetGame' } },
        },
    },
});

/**
 * All of poker's behaviour as a state machine:
 *
 *   dealing (ante, 5 cards each) → advancing
 *   advancing: one left → settling; showdown → settling; stage done → next stage (bet1 → draw → bet2 → showdown);
 *              a bot's turn → botTurn; the player's → playerBets | playerDraws; both come back to advancing
 *   settling ─NEXT_HAND→ dealing  (or gameOver after a pause when one seat is left ─NEW_GAME→ dealing)
 *
 * The rules are pure functions in moves.ts; the machine only decides when they run.
 */
export class PokerLogic extends GameLogic<typeof pokerMachine> {
    protected readonly machine = pokerMachine;
}
