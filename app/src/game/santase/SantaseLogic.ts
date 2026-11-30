import { assign, enqueueActions, setup } from 'xstate';
import type { CardData } from '../../components';
import { GameLogic } from '../base/GameLogic';
import {
    botTurn,
    canClose,
    canExchange,
    canPlay,
    clearTable,
    closeTalon,
    createContext,
    dealNext,
    drawNext,
    exchangeTrump,
    finishHand,
    handsEmpty,
    matchWinner,
    playCard,
    resetMatch,
    someoneReachedTarget,
    startHand,
    takeTrick,
    type SantaseInput,
    type Step,
} from './moves';
import type { SantaseContext, SantaseEmitted, SantaseEvent, SantasePhase } from './types';

/** The bits of XState's `enqueue` that a Step needs. */
interface Enqueue {
    assign(assigner: () => SantaseContext): void;
    emit(event: SantaseEmitted): void;
}

/**
 * Apply a pure Step: new context + its announcements.
 * (The context goes in through a function: in an object, XState would call `shuffle` as an assigner.)
 */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const santaseMachine = setup({
    types: {
        input: {} as SantaseInput,
        context: {} as SantaseContext,
        events: {} as SantaseEvent,
        emitted: {} as SantaseEmitted,
        tags: {} as SantasePhase,
    },

    delays: {
        deal: ({ context }) => context.rules.dealDelay,
        draw: ({ context }) => context.rules.drawDelay,
        botThinks: ({ context }) => context.rules.botDelay,
        trickPause: ({ context }) => context.rules.trickDelay,
    },

    guards: {
        dealDone: ({ context }) => context.dealQueue.length === 0,
        drawDone: ({ context }) => context.drawQueue.length === 0,
        mustDraw: ({ context }) => context.drawQueue.length > 0,
        playersTurn: ({ context }) => context.turn === 'player',
        playerMayPlay: ({ context, event }) => event.type === 'PLAY' && canPlay(context, 'player', event.card),
        playerMayExchange: ({ context }) => canExchange(context, 'player'),
        playerMayClose: ({ context }) => canClose(context, 'player'),
        trickComplete: ({ context }) => context.trick.length === 2,
        reachedTarget: ({ context }) => someoneReachedTarget(context),
        handsEmpty: ({ context }) => handsEmpty(context),
        matchWon: ({ context }) => matchWinner(context) !== null,
    },

    actions: {
        resetMatch: assign(({ context }) => resetMatch(context)),
        startHand: enqueueActions(({ context, enqueue }) => commit(enqueue, startHand(context))),
        dealNext: enqueueActions(({ context, enqueue }) => commit(enqueue, dealNext(context))),
        drawNext: enqueueActions(({ context, enqueue }) => commit(enqueue, drawNext(context))),
        playerPlays: enqueueActions(({ context, enqueue }, params: { card: CardData }) => commit(enqueue, playCard(context, 'player', params.card))),
        playerExchanges: enqueueActions(({ context, enqueue }) => commit(enqueue, exchangeTrump(context, 'player'))),
        playerCloses: enqueueActions(({ context, enqueue }) => commit(enqueue, closeTalon(context, 'player'))),
        botPlays: enqueueActions(({ context, enqueue }) => commit(enqueue, botTurn(context))),
        takeTrick: enqueueActions(({ context, enqueue }) => commit(enqueue, takeTrick(context))),
        finishHand: enqueueActions(({ context, enqueue }) => commit(enqueue, finishHand(context))),
        announceMatch: enqueueActions(({ context, enqueue }) => {
            const winner = matchWinner(context);
            if (winner) enqueue.emit({ type: 'matchEnded', winner, matchPoints: context.matchPoints });
        }),
        clearTable: enqueueActions(({ context, enqueue }) => commit(enqueue, clearTable(context))),
    },
}).createMachine({
    id: 'santase',
    context: ({ input }) => createContext(input),
    initial: 'newMatch',
    states: {
        newMatch: {
            entry: 'resetMatch',
            always: 'hand',
        },

        hand: {
            initial: 'shuffling',
            states: {
                shuffling: {
                    entry: 'startHand',
                    always: 'dealing',
                },

                dealing: {
                    tags: 'dealing',
                    entry: 'dealNext',
                    after: { deal: [{ guard: 'dealDone', target: 'nextTurn' }, { target: 'dealing', reenter: true }] },
                },

                nextTurn: {
                    tags: 'playing',
                    always: [{ guard: 'playersTurn', target: 'playerMove' }, { target: 'botMove' }],
                },

                playerMove: {
                    tags: 'playing',
                    on: {
                        PLAY: { guard: 'playerMayPlay', target: 'cardPlayed', actions: { type: 'playerPlays', params: ({ event }) => ({ card: event.card }) } },
                        EXCHANGE_TRUMP: { guard: 'playerMayExchange', actions: 'playerExchanges' },
                        CLOSE: { guard: 'playerMayClose', actions: 'playerCloses' },
                    },
                },

                botMove: {
                    tags: 'playing',
                    after: { botThinks: { target: 'cardPlayed', actions: 'botPlays' } },
                },

                cardPlayed: {
                    tags: 'playing',
                    always: [{ guard: 'reachedTarget', target: 'over' }, { guard: 'trickComplete', target: 'trickOnTable' }, { target: 'nextTurn' }],
                },

                trickOnTable: {
                    tags: 'playing',
                    after: { trickPause: { target: 'trickTaken', actions: 'takeTrick' } },
                },

                trickTaken: {
                    tags: 'playing',
                    always: [{ guard: 'reachedTarget', target: 'over' }, { guard: 'handsEmpty', target: 'over' }, { guard: 'mustDraw', target: 'drawing' }, { target: 'nextTurn' }],
                },

                drawing: {
                    tags: 'playing',
                    entry: 'drawNext',
                    after: { draw: [{ guard: 'drawDone', target: 'nextTurn' }, { target: 'drawing', reenter: true }] },
                },

                over: {
                    entry: 'finishHand',
                    always: [{ guard: 'matchWon', target: '#santase.matchOver' }, { target: 'waiting' }],
                },

                waiting: {
                    tags: 'handOver',
                    on: { NEXT_HAND: { target: 'shuffling', actions: 'clearTable' } },
                },
            },
        },

        matchOver: {
            tags: 'matchOver',
            entry: 'announceMatch',
            on: { NEW_MATCH: { target: 'newMatch', actions: 'clearTable' } },
        },
    },
});

/**
 * All of Santase (66) as a state machine, player against a bot:
 *
 *   newMatch → hand: shuffling → dealing (3+3, trump, 3+3)
 *     → nextTurn → playerMove (PLAY / EXCHANGE_TRUMP / CLOSE) | botMove
 *     → cardPlayed → trickOnTable → trickTaken → drawing (winner first) → nextTurn …
 *     → over (66 reached, last trick, or a failed close) → waiting ─NEXT_HAND→ shuffling
 *   → matchOver at 11 game points ─NEW_MATCH→ newMatch
 *
 * The rules themselves are pure functions in `rules.ts` / `moves.ts`; the bot is in `bot.ts`.
 */
export class SantaseLogic extends GameLogic<typeof santaseMachine> {
    protected readonly machine = santaseMachine;
}
