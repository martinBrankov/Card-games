import { assign, enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { act, botTurn, createContext, legalBets, resetGame, settle, startHand, turnOf, type SvaraInput, type Step } from './moves';
import type { SvaraContext, SvaraEmitted, SvaraEvent, SvaraPhase } from './types';

export type { SvaraInput };

/** The bits of XState's `enqueue` that a Step needs. */
interface Enqueue {
    assign(assigner: () => SvaraContext): void;
    emit(event: SvaraEmitted): void;
}

/** Apply a pure Step: new context + its announcements (the context goes in through a function so XState does not call `shuffle` as an assigner). */
function commit(enqueue: Enqueue, step: Step | null): void {
    if (!step) return;
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const YOU = 'you';

const machine = setup({
    types: {
        input: {} as SvaraInput,
        context: {} as SvaraContext,
        events: {} as SvaraEvent,
        emitted: {} as SvaraEmitted,
        tags: {} as SvaraPhase,
    },
    delays: {
        bot: ({ context }) => context.rules.botDelay,
        result: ({ context }) => context.rules.resultDelay,
        deal: ({ context }) => context.rules.dealDelay,
    },
    guards: {
        oneLeft: ({ context }) => context.active.length === 1,
        roundDone: ({ context }) => context.pending.length === 0,
        botsTurn: ({ context }) => turnOf(context) !== null && turnOf(context) !== YOU,
        canBet: ({ context, event }) => event.type === 'BET' && legalBets(context, YOU).some((o) => o.kind === event.kind),
        gameEnds: ({ context }) => context.gameWinner !== null,
        gameGoes: ({ context }) => context.gameWinner === null,
    },
    actions: {
        startHand: enqueueActions(({ context, enqueue }) => commit(enqueue, startHand(context))),
        playerBet: enqueueActions(({ context, event, enqueue }) => event.type === 'BET' && commit(enqueue, act(context, YOU, event.kind))),
        botTurn: enqueueActions(({ context, enqueue }) => commit(enqueue, botTurn(context))),
        settle: enqueueActions(({ context, enqueue }) => commit(enqueue, settle(context))),
        resetGame: enqueueActions(({ context, enqueue }) => commit(enqueue, resetGame(context))),
        clearHand: assign({ result: null }),
    },
}).createMachine({
    id: 'svara',
    context: ({ input }) => createContext(input),
    initial: 'dealing',
    states: {
        dealing: {
            entry: 'startHand',
            after: { deal: 'advancing' },
        },
        /** Decides who acts next, or ends the hand. Passes straight through. */
        advancing: {
            always: [
                { guard: 'oneLeft', target: 'settling' },
                { guard: 'roundDone', target: 'settling' },
                { guard: 'botsTurn', target: 'botTurn' },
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
 * „Свара“ as a state machine:
 *
 *   dealing (ante, 3 cards each; a svara: the tied seats, no ante) → advancing
 *   advancing: one left / the round done → settling; a bot's turn → botTurn; the player's → playerBets
 *   settling ─NEXT_HAND→ dealing (a tie deals the svara)  (or gameOver after a pause ─NEW_GAME→ dealing)
 *
 * The rules are pure functions in moves.ts; the machine only decides when they run.
 */
export class SvaraLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
