import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { bid, biddingDone, botBid, botPlay, createContext, legalFor, play, resetGame, scoreHand, startHand, takeTrick, type SpadesInput, type Step } from './moves';
import { same } from './rules';
import type { SpadesContext, SpadesEmitted, SpadesEvent, SpadesPhase } from './types';

export type { SpadesInput };

interface Enqueue {
    assign(assigner: () => SpadesContext): void;
    emit(event: SpadesEmitted): void;
}

/** Apply a pure Step: new context + its announcements (through a function: the context holds `shuffle`). */
function commit(enqueue: Enqueue, step: Step | null): void {
    if (!step) return;
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as SpadesInput,
        context: {} as SpadesContext,
        events: {} as SpadesEvent,
        emitted: {} as SpadesEmitted,
        tags: {} as SpadesPhase,
    },
    delays: {
        deal: ({ context }) => context.rules.dealDelay,
        bot: ({ context }) => context.rules.botDelay,
        trick: ({ context }) => context.rules.trickDelay,
        result: ({ context }) => context.rules.resultDelay,
    },
    guards: {
        biddingDone: ({ context }) => biddingDone(context),
        canBid: ({ context, event }) => event.type === 'BID' && context.turn === 'south' && context.bids.south === null && event.tricks >= 0 && event.tricks <= 13,
        trickFull: ({ context }) => context.trick.length === 4,
        handDone: ({ context }) => context.tricksPlayed === 13,
        botsTurn: ({ context }) => context.turn !== 'south',
        canPlay: ({ context, event }) => event.type === 'PLAY' && legalFor(context, 'south').some((c) => same(c, event.card)),
        gameOver: ({ context }) => context.winner !== null,
        gameGoes: ({ context }) => context.winner === null,
    },
    actions: {
        startHand: enqueueActions(({ context, enqueue }) => commit(enqueue, startHand(context))),
        playerBid: enqueueActions(({ context, event, enqueue }) => event.type === 'BID' && commit(enqueue, bid(context, 'south', event.tricks))),
        botBid: enqueueActions(({ context, enqueue }) => commit(enqueue, botBid(context))),
        playerPlay: enqueueActions(({ context, event, enqueue }) => event.type === 'PLAY' && commit(enqueue, play(context, 'south', event.card))),
        botPlay: enqueueActions(({ context, enqueue }) => commit(enqueue, botPlay(context))),
        takeTrick: enqueueActions(({ context, enqueue }) => commit(enqueue, takeTrick(context))),
        scoreHand: enqueueActions(({ context, enqueue }) => commit(enqueue, scoreHand(context))),
        resetGame: enqueueActions(({ context, enqueue }) => commit(enqueue, resetGame(context))),
    },
}).createMachine({
    id: 'spades',
    context: ({ input }) => createContext(input),
    initial: 'dealing',
    states: {
        dealing: {
            entry: 'startHand',
            after: { deal: 'bidding' },
        },
        bidding: {
            initial: 'advancing',
            states: {
                advancing: {
                    always: [{ guard: 'biddingDone', target: '#spades.playing' }, { guard: 'botsTurn', target: 'botBid' }, { target: 'playerBid' }],
                },
                botBid: {
                    tags: 'bidding',
                    after: { bot: { target: 'advancing', actions: 'botBid' } },
                },
                playerBid: {
                    tags: 'bidding',
                    on: { BID: { guard: 'canBid', target: 'advancing', actions: 'playerBid' } },
                },
            },
        },
        playing: {
            initial: 'advancing',
            states: {
                advancing: {
                    always: [
                        { guard: 'trickFull', target: 'trickPause' },
                        { guard: 'handDone', target: '#spades.settling' },
                        { guard: 'botsTurn', target: 'botTurn' },
                        { target: 'playerTurn' },
                    ],
                },
                botTurn: { tags: 'playing', after: { bot: { target: 'advancing', actions: 'botPlay' } } },
                playerTurn: { tags: 'playing', on: { PLAY: { guard: 'canPlay', target: 'advancing', actions: 'playerPlay' } } },
                trickPause: { tags: 'playing', after: { trick: { target: 'advancing', actions: 'takeTrick' } } },
            },
        },
        settling: {
            tags: 'handOver',
            entry: 'scoreHand',
            after: { result: { guard: 'gameOver', target: 'gameOver' } },
            on: { NEXT_HAND: { guard: 'gameGoes', target: 'dealing' } },
        },
        gameOver: {
            tags: 'gameOver',
            on: { NEW_GAME: { target: 'dealing', actions: 'resetGame' } },
        },
    },
});

/**
 * „Пика“ as a state machine:
 *
 *   dealing (13 each) → bidding (from the dealer's left: bots after a pause, you ─BID→) → playing
 *   playing: advancing → botTurn | playerTurn ─PLAY→ advancing; a full trick → trickPause → (taken) advancing;
 *            13 tricks → settling (the teams' points) ─NEXT_HAND→ dealing  |  gameOver ─NEW_GAME→ dealing
 */
export class SpadesLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
