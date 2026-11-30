import { assign, enqueueActions, setup } from 'xstate';
import type { CardData } from '../../components';
import { GameLogic } from '../base/GameLogic';
import {
    announceMatch,
    biddingOver,
    botCall,
    botPlay,
    canPlay,
    clearTable,
    createContext,
    dealNext,
    dealRest,
    everyonePassed,
    findAllDeclarations,
    finishHand,
    handsEmpty,
    legalCalls,
    makeCall,
    matchWinner,
    passTheDeal,
    playCard,
    resetMatch,
    startHand,
    takeTrick,
    type BelotInput,
    type Step,
} from './moves';
import type { Call } from './rules';
import type { BelotContext, BelotEmitted, BelotEvent, BelotPhase } from './types';

/** The bits of XState's `enqueue` that a Step needs. */
interface Enqueue {
    assign(assigner: () => BelotContext): void;
    emit(event: BelotEmitted): void;
}

/** Apply a pure Step (the context goes in through a function so XState doesn't call `shuffle`). */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const belotMachine = setup({
    types: {
        input: {} as BelotInput,
        context: {} as BelotContext,
        events: {} as BelotEvent,
        emitted: {} as BelotEmitted,
        tags: {} as BelotPhase,
    },

    delays: {
        deal: ({ context }) => context.rules.dealDelay,
        botThinks: ({ context }) => context.rules.botDelay,
        trickPause: ({ context }) => context.rules.trickDelay,
        redealPause: ({ context }) => context.rules.redealDelay,
    },

    guards: {
        dealDone: ({ context }) => context.dealQueue.length === 0,
        playersTurn: ({ context }) => context.turn === 'south',
        playerMayCall: ({ context, event }) => event.type === 'BID' && legalCalls(context, 'south').includes(event.call),
        playerMayPlay: ({ context, event }) => event.type === 'PLAY' && canPlay(context, 'south', event.card),
        everyonePassed: ({ context }) => everyonePassed(context),
        biddingOver: ({ context }) => biddingOver(context),
        trickComplete: ({ context }) => context.trick.length === 4,
        handsEmpty: ({ context }) => handsEmpty(context),
        matchWon: ({ context }) => matchWinner(context) !== null,
    },

    actions: {
        resetMatch: assign(({ context }) => resetMatch(context)),
        startHand: enqueueActions(({ context, enqueue }) => commit(enqueue, startHand(context))),
        dealNext: enqueueActions(({ context, enqueue }) => commit(enqueue, dealNext(context))),
        dealRest: enqueueActions(({ context, enqueue }) => commit(enqueue, dealRest(context))),
        passTheDeal: enqueueActions(({ context, enqueue }) => commit(enqueue, passTheDeal(context))),
        playerCalls: enqueueActions(({ context, enqueue }, params: { call: Call }) => commit(enqueue, makeCall(context, 'south', params.call))),
        botCalls: enqueueActions(({ context, enqueue }) => commit(enqueue, botCall(context))),
        findDeclarations: enqueueActions(({ context, enqueue }) => commit(enqueue, findAllDeclarations(context))),
        playerPlays: enqueueActions(({ context, enqueue }, params: { card: CardData }) => commit(enqueue, playCard(context, 'south', params.card))),
        botPlays: enqueueActions(({ context, enqueue }) => commit(enqueue, botPlay(context))),
        takeTrick: enqueueActions(({ context, enqueue }) => commit(enqueue, takeTrick(context))),
        finishHand: enqueueActions(({ context, enqueue }) => commit(enqueue, finishHand(context))),
        announceMatch: enqueueActions(({ context, enqueue }) => commit(enqueue, announceMatch(context))),
        clearTable: enqueueActions(({ context, enqueue }) => commit(enqueue, clearTable(context))),
    },
}).createMachine({
    id: 'belot',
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
                    always: 'dealingFirst',
                },

                dealingFirst: {
                    tags: 'dealing',
                    entry: 'dealNext',
                    after: { deal: [{ guard: 'dealDone', target: 'bidding' }, { target: 'dealingFirst', reenter: true }] },
                },

                bidding: {
                    tags: 'bidding',
                    initial: 'nextCaller',
                    states: {
                        nextCaller: {
                            always: [{ guard: 'playersTurn', target: 'playerCall' }, { target: 'botCall' }],
                        },
                        playerCall: {
                            on: { BID: { guard: 'playerMayCall', target: 'called', actions: { type: 'playerCalls', params: ({ event }) => ({ call: event.call }) } } },
                        },
                        botCall: {
                            after: { botThinks: { target: 'called', actions: 'botCalls' } },
                        },
                        called: {
                            always: [
                                { guard: 'everyonePassed', target: '#belot.hand.redeal' },
                                { guard: 'biddingOver', target: '#belot.hand.dealingRest', actions: 'dealRest' },
                                { target: 'nextCaller' },
                            ],
                        },
                    },
                },

                redeal: {
                    tags: 'dealing',
                    entry: 'passTheDeal',
                    after: { redealPause: 'shuffling' },
                },

                dealingRest: {
                    tags: 'dealing',
                    entry: 'dealNext',
                    after: { deal: [{ guard: 'dealDone', target: 'declaring' }, { target: 'dealingRest', reenter: true }] },
                },

                declaring: {
                    entry: 'findDeclarations',
                    always: 'nextTurn',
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
                    always: [{ guard: 'matchWon', target: '#belot.matchOver' }, { target: 'waiting' }],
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
 * All of Belot as a state machine: you and your partner (bot) against two bots.
 *
 *   newMatch → hand: shuffling → dealingFirst (3 + 2 each)
 *     → bidding: nextCaller → playerCall (BID) | botCall → called
 *         ├ four passes → redeal (the next player deals)
 *         └ three passes after a bid / контра → dealingRest (3 more each)
 *     → declaring → nextTurn → playerMove (PLAY) | botMove → cardPlayed → trickOnTable → trickTaken …
 *     → over (8 tricks played) → waiting ─NEXT_HAND→ shuffling
 *   → matchOver at 151 ─NEW_MATCH→ newMatch
 *
 * What happens is in `moves.ts` (pure functions), the card rules in `rules.ts`,
 * announcements in `declarations.ts`, points in `scoring.ts`, the bots in `bot.ts`.
 */
export class BelotLogic extends GameLogic<typeof belotMachine> {
    protected readonly machine = belotMachine;
}
