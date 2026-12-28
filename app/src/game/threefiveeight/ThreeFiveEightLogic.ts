import { enqueueActions, setup, assign } from 'xstate';
import type { CardData } from '../../components';
import { GameLogic } from '../base/GameLogic';
import {
    announceMatch,
    botChoosesTrump,
    botDiscards,
    botGives,
    botPlays,
    canDiscard,
    canPlay,
    chooseTrumpStep,
    clearTable,
    confirmSwap,
    createContext,
    dealNext,
    discard,
    finishHand,
    give,
    giver,
    handsEmpty,
    matchOver,
    playCard,
    resetMatch,
    startHand,
    takeKitty,
    takeTrick,
    trickComplete,
    type Step,
    type ThreeFiveEightInput,
} from './moves';
import { has, type Seat, type Trump } from './rules';
import type { ThreeFiveEightContext, ThreeFiveEightEmitted, ThreeFiveEightEvent, ThreeFiveEightPhase } from './types';

/** The bits of XState's `enqueue` that a Step needs. */
interface Enqueue {
    assign(assigner: () => ThreeFiveEightContext): void;
    emit(event: ThreeFiveEightEmitted): void;
}

/** Apply a pure Step (the context goes in through a function: XState would call `shuffle` as an assigner). */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as ThreeFiveEightInput,
        context: {} as ThreeFiveEightContext,
        events: {} as ThreeFiveEightEvent,
        emitted: {} as ThreeFiveEightEmitted,
        tags: {} as ThreeFiveEightPhase,
    },

    delays: {
        deal: ({ context }) => context.rules.dealDelay,
        botThinks: ({ context }) => context.rules.botDelay,
        trickPause: ({ context }) => context.rules.trickDelay,
    },

    guards: {
        dealDone: ({ context }) => context.dealQueue.length === 0,
        noExchange: ({ context }) => giver(context) === null,
        playerMustConfirm: ({ context }) => context.awaitingConfirm,
        playerGives: ({ context }) => giver(context) === 'south',
        playerMayGive: ({ context, event }) => event.type === 'GIVE' && giver(context) === 'south' && has(context.hands.south, event.card)
            && (event.to === undefined || context.exchanges.some((e) => e.from === 'south' && e.to === event.to)),
        playerDeals: ({ context }) => context.dealer === 'south',
        playerMayDiscard: ({ context, event }) => event.type === 'DISCARD' && context.dealer === 'south' && canDiscard(context, event.cards),
        playersTurn: ({ context }) => context.turn === 'south',
        playerMayPlay: ({ context, event }) => event.type === 'PLAY' && canPlay(context, 'south', event.card),
        trickComplete: ({ context }) => trickComplete(context),
        handsEmpty: ({ context }) => handsEmpty(context),
        matchOver: ({ context }) => matchOver(context),
    },

    actions: {
        resetMatch: assign(({ context }) => resetMatch(context)),
        startHand: enqueueActions(({ context, enqueue }) => commit(enqueue, startHand(context))),
        dealNext: enqueueActions(({ context, enqueue }) => commit(enqueue, dealNext(context))),
        playerGives: enqueueActions(({ context, enqueue }, params: { card: CardData; to?: Seat }) => commit(enqueue, give(context, params.card, params.to))),
        botGives: enqueueActions(({ context, enqueue }) => commit(enqueue, botGives(context))),
        confirmSwap: assign(({ context }) => confirmSwap(context)),
        playerChoosesTrump: enqueueActions(({ context, enqueue }, params: { trump: Trump }) => commit(enqueue, chooseTrumpStep(context, params.trump))),
        botChoosesTrump: enqueueActions(({ context, enqueue }) => commit(enqueue, botChoosesTrump(context))),
        takeKitty: enqueueActions(({ context, enqueue }) => commit(enqueue, takeKitty(context))),
        playerDiscards: enqueueActions(({ context, enqueue }, params: { cards: CardData[] }) => commit(enqueue, discard(context, params.cards))),
        botDiscards: enqueueActions(({ context, enqueue }) => commit(enqueue, botDiscards(context))),
        playerPlays: enqueueActions(({ context, enqueue }, params: { card: CardData }) => commit(enqueue, playCard(context, 'south', params.card))),
        botPlays: enqueueActions(({ context, enqueue }) => commit(enqueue, botPlays(context))),
        takeTrick: enqueueActions(({ context, enqueue }) => commit(enqueue, takeTrick(context))),
        finishHand: enqueueActions(({ context, enqueue }) => commit(enqueue, finishHand(context))),
        announceMatch: enqueueActions(({ context, enqueue }) => commit(enqueue, announceMatch(context))),
        clearTable: enqueueActions(({ context, enqueue }) => commit(enqueue, clearTable(context))),
    },
}).createMachine({
    id: 'threeFiveEight',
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
                    after: { deal: [{ guard: 'dealDone', target: 'exchanging' }, { target: 'dealing', reenter: true }] },
                },

                exchanging: {
                    tags: 'exchanging',
                    always: [{ guard: 'playerMustConfirm', target: 'playerConfirms' }, { guard: 'noExchange', target: 'trumping' }, { guard: 'playerGives', target: 'playerGives' }, { target: 'botGives' }],
                },

                playerConfirms: {
                    tags: 'exchanging',
                    on: { CONFIRM: { target: 'exchanging', actions: 'confirmSwap' } },
                },

                playerGives: {
                    tags: 'exchanging',
                    on: { GIVE: { guard: 'playerMayGive', target: 'exchanging', actions: { type: 'playerGives', params: ({ event }) => ({ card: event.card, to: event.to }) } } },
                },

                botGives: {
                    tags: 'exchanging',
                    after: { botThinks: { target: 'exchanging', actions: 'botGives' } },
                },

                trumping: {
                    tags: 'trumping',
                    always: [{ guard: 'playerDeals', target: 'playerTrump' }, { target: 'botTrump' }],
                },

                playerTrump: {
                    tags: 'trumping',
                    on: { TRUMP: { target: 'kitty', actions: { type: 'playerChoosesTrump', params: ({ event }) => ({ trump: event.trump }) } } },
                },

                botTrump: {
                    tags: 'trumping',
                    after: { botThinks: { target: 'kitty', actions: 'botChoosesTrump' } },
                },

                kitty: {
                    tags: 'discarding',
                    entry: 'takeKitty',
                    always: [{ guard: 'playerDeals', target: 'playerDiscards' }, { target: 'botDiscards' }],
                },

                playerDiscards: {
                    tags: 'discarding',
                    on: { DISCARD: { guard: 'playerMayDiscard', target: 'nextTurn', actions: { type: 'playerDiscards', params: ({ event }) => ({ cards: event.cards }) } } },
                },

                botDiscards: {
                    tags: 'discarding',
                    after: { botThinks: { target: 'nextTurn', actions: 'botDiscards' } },
                },

                nextTurn: {
                    tags: 'playing',
                    always: [{ guard: 'playersTurn', target: 'playerMove' }, { target: 'botMove' }],
                },

                playerMove: {
                    tags: 'playing',
                    on: { PLAY: { guard: 'playerMayPlay', target: 'cardPlayed', actions: { type: 'playerPlays', params: ({ event }) => ({ card: event.card }) } } },
                },

                botMove: {
                    tags: 'playing',
                    after: { botThinks: { target: 'cardPlayed', actions: 'botPlays' } },
                },

                cardPlayed: {
                    tags: 'playing',
                    always: [{ guard: 'trickComplete', target: 'trickOnTable' }, { target: 'nextTurn' }],
                },

                trickOnTable: {
                    tags: 'playing',
                    after: { trickPause: { target: 'trickTaken', actions: 'takeTrick' } },
                },

                trickTaken: {
                    tags: 'playing',
                    always: [{ guard: 'handsEmpty', target: 'over' }, { target: 'nextTurn' }],
                },

                over: {
                    entry: 'finishHand',
                    always: [{ guard: 'matchOver', target: '#threeFiveEight.matchOver' }, { target: 'waiting' }],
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
 * All of 3-5-8 as a state machine, you against two bots:
 *
 *   newMatch → hand: shuffling (the deal moves on, quotas 8 / 5 / 3) → dealing (16 each + 4 kitty)
 *     → exchanging (each trick over the quota last deal: one card to a player who was under,
 *       who returns the highest card of that suit; a swap with the player waits for CONFIRM) → trumping (the dealer; or no trumps)
 *     → kitty (the dealer takes it) → discarding (the dealer lays down 4)
 *     → nextTurn → playerMove | botMove → cardPlayed → trickOnTable → trickTaken … 16 tricks
 *     → over (tricks − quota added to the score) → waiting ─NEXT_HAND→ shuffling
 *   → matchOver after 9 deals ─NEW_MATCH→ newMatch
 *
 * The rules are pure functions in `rules.ts` / `moves.ts`; the bot is in `bot.ts`.
 */
export class ThreeFiveEightLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
