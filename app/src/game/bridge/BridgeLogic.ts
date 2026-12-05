import { assign, enqueueActions, setup } from 'xstate';
import type { CardData } from '../../components';
import { GameLogic } from '../base/GameLogic';
import {
    allPassed,
    bidDone,
    botCall,
    botPlay,
    callerIsPlayer,
    clearTable,
    createContext,
    dealNext,
    finishHand,
    handsEmpty,
    makeCall,
    nextBoard,
    passOut,
    playCard,
    playerMayCall,
    playerMayPlay,
    playersMove,
    resetGame,
    setContract,
    startHand,
    takeTrick,
    trickComplete,
    type BridgeInput,
    type Step,
} from './moves';
import type { Call, Seat } from './rules';
import type { BridgeContext, BridgeEmitted, BridgeEvent, BridgePhase } from './types';

/** The bits of XState's `enqueue` that a Step needs. */
interface Enqueue {
    assign(assigner: () => BridgeContext): void;
    emit(event: BridgeEmitted): void;
}

/** Apply a pure Step (the context goes in through a function so XState doesn't call `shuffle`). */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const bridgeMachine = setup({
    types: {
        input: {} as BridgeInput,
        context: {} as BridgeContext,
        events: {} as BridgeEvent,
        emitted: {} as BridgeEmitted,
        tags: {} as BridgePhase,
    },

    delays: {
        deal: ({ context }) => context.rules.dealDelay,
        botThinks: ({ context }) => context.rules.botDelay,
        trickPause: ({ context }) => context.rules.trickDelay,
    },

    guards: {
        dealDone: ({ context }) => context.dealQueue.length === 0,
        callerIsPlayer: ({ context }) => callerIsPlayer(context),
        playerMayCall: ({ context, event }) => event.type === 'BID' && playerMayCall(context, event.call),
        biddingOver: ({ context }) => bidDone(context),
        allPassed: ({ context }) => allPassed(context),
        playersMove: ({ context }) => playersMove(context),
        playerMayPlay: ({ context, event }) => event.type === 'PLAY' && playerMayPlay(context, event.seat, event.card),
        trickComplete: ({ context }) => trickComplete(context),
        handsEmpty: ({ context }) => handsEmpty(context),
    },

    actions: {
        resetGame: assign(({ context }) => resetGame(context)),
        startHand: enqueueActions(({ context, enqueue }) => commit(enqueue, startHand(context))),
        dealNext: enqueueActions(({ context, enqueue }) => commit(enqueue, dealNext(context))),
        playerCalls: enqueueActions(({ context, enqueue }, params: { call: Call }) => commit(enqueue, makeCall(context, 'south', params.call))),
        botCalls: enqueueActions(({ context, enqueue }) => commit(enqueue, botCall(context))),
        passOut: enqueueActions(({ context, enqueue }) => commit(enqueue, passOut(context))),
        setContract: enqueueActions(({ context, enqueue }) => commit(enqueue, setContract(context))),
        playerPlays: enqueueActions(({ context, enqueue }, params: { seat: Seat; card: CardData }) => commit(enqueue, playCard(context, params.seat, params.card))),
        botPlays: enqueueActions(({ context, enqueue }) => commit(enqueue, botPlay(context))),
        takeTrick: enqueueActions(({ context, enqueue }) => commit(enqueue, takeTrick(context))),
        finishHand: enqueueActions(({ context, enqueue }) => commit(enqueue, finishHand(context))),
        nextBoard: enqueueActions(({ context, enqueue }) => commit(enqueue, nextBoard(context))),
        clearTable: enqueueActions(({ context, enqueue }) => commit(enqueue, clearTable(context))),
    },
}).createMachine({
    id: 'bridge',
    context: ({ input }) => createContext(input),
    initial: 'newGame',
    states: {
        newGame: {
            entry: 'resetGame',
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
                    after: { deal: [{ guard: 'dealDone', target: 'bidding' }, { target: 'dealing', reenter: true }] },
                },

                bidding: {
                    tags: 'bidding',
                    initial: 'nextCaller',
                    states: {
                        nextCaller: {
                            always: [{ guard: 'callerIsPlayer', target: 'playerCall' }, { target: 'botCall' }],
                        },
                        playerCall: {
                            on: { BID: { guard: 'playerMayCall', target: 'called', actions: { type: 'playerCalls', params: ({ event }) => ({ call: event.call }) } } },
                        },
                        botCall: {
                            after: { botThinks: { target: 'called', actions: 'botCalls' } },
                        },
                        called: {
                            always: [
                                { guard: 'allPassed', target: '#bridge.hand.passedOut' },
                                { guard: 'biddingOver', target: '#bridge.hand.playing', actions: 'setContract' },
                                { target: 'nextCaller' },
                            ],
                        },
                    },
                },

                passedOut: {
                    tags: 'handOver',
                    entry: 'passOut',
                    on: { NEXT_HAND: { target: 'shuffling', actions: 'nextBoard' } },
                },

                playing: {
                    initial: 'nextTurn',
                    states: {
                        nextTurn: {
                            tags: 'playing',
                            always: [{ guard: 'playersMove', target: 'playerMove' }, { target: 'botMove' }],
                        },
                        playerMove: {
                            tags: 'playing',
                            on: {
                                PLAY: {
                                    guard: 'playerMayPlay',
                                    target: 'cardPlayed',
                                    actions: { type: 'playerPlays', params: ({ event }) => ({ seat: event.seat, card: event.card }) },
                                },
                            },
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
                            always: [{ guard: 'handsEmpty', target: '#bridge.hand.over' }, { target: 'nextTurn' }],
                        },
                    },
                },

                over: {
                    entry: 'finishHand',
                    always: 'waiting',
                },

                waiting: {
                    tags: 'handOver',
                    on: { NEXT_HAND: { target: 'shuffling', actions: 'nextBoard' } },
                },
            },
        },
    },
    on: {
        NEW_GAME: { target: '.newGame', reenter: true, actions: 'clearTable' },
    },
});

/**
 * All of Bridge as a state machine: you (south) and your partner (north) against two bots (east, west).
 *
 *   newGame → hand: shuffling → dealing (13 each) → bidding: nextCaller → playerCall (BID) | botCall → called
 *       ├ four passes → passedOut (score 0) ─NEXT_HAND→ shuffling
 *       └ a bid and three passes → playing (the declarer's left-hand opponent leads, then the dummy opens)
 *           nextTurn → playerMove (PLAY) | botMove → cardPlayed → trickOnTable → trickTaken …
 *   → over (13 tricks played, the board is scored) → waiting ─NEXT_HAND→ shuffling (next dealer, next zone)
 *
 * What happens is in `moves.ts` (pure functions), the card and bidding rules and the score in `rules.ts`, the bots in `bot.ts`.
 * Stopping the machine (leaving the game, NEW_GAME) cancels every pending bot move.
 */
export class BridgeLogic extends GameLogic<typeof bridgeMachine> {
    protected readonly machine = bridgeMachine;
}
