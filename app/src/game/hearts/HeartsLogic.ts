import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botPlay, canPass, createContext, legalFor, pass, play, resetGame, scoreHand, startHand, takeTrick, type HeartsInput, type Step } from './moves';
import { same } from './rules';
import type { HeartsContext, HeartsEmitted, HeartsEvent, HeartsPhase } from './types';

export type { HeartsInput };

interface Enqueue {
    assign(assigner: () => HeartsContext): void;
    emit(event: HeartsEmitted): void;
}

/** Apply a pure Step: new context + its announcements (through a function: the context holds `shuffle`). */
function commit(enqueue: Enqueue, step: Step | null): void {
    if (!step) return;
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as HeartsInput,
        context: {} as HeartsContext,
        events: {} as HeartsEvent,
        emitted: {} as HeartsEmitted,
        tags: {} as HeartsPhase,
    },
    delays: {
        deal: ({ context }) => context.rules.dealDelay,
        bot: ({ context }) => context.rules.botDelay,
        trick: ({ context }) => context.rules.trickDelay,
        result: ({ context }) => context.rules.resultDelay,
    },
    guards: {
        noPass: ({ context }) => context.direction === 'none',
        canPass: ({ context, event }) => event.type === 'PASS' && canPass(context, event.cards),
        trickFull: ({ context }) => context.trick.length === 4,
        handDone: ({ context }) => context.tricksPlayed === 13,
        botsTurn: ({ context }) => context.turn !== 'south',
        canPlay: ({ context, event }) => event.type === 'PLAY' && legalFor(context, 'south').some((c) => same(c, event.card)),
        gameOver: ({ context }) => context.winners !== null,
        gameGoes: ({ context }) => context.winners === null,
    },
    actions: {
        startHand: enqueueActions(({ context, enqueue }) => commit(enqueue, startHand(context))),
        pass: enqueueActions(({ context, event, enqueue }) => event.type === 'PASS' && commit(enqueue, pass(context, event.cards))),
        playerPlay: enqueueActions(({ context, event, enqueue }) => event.type === 'PLAY' && commit(enqueue, play(context, 'south', event.card))),
        botPlay: enqueueActions(({ context, enqueue }) => commit(enqueue, botPlay(context))),
        takeTrick: enqueueActions(({ context, enqueue }) => commit(enqueue, takeTrick(context))),
        scoreHand: enqueueActions(({ context, enqueue }) => commit(enqueue, scoreHand(context))),
        resetGame: enqueueActions(({ context, enqueue }) => commit(enqueue, resetGame(context))),
    },
}).createMachine({
    id: 'hearts',
    context: ({ input }) => createContext(input),
    initial: 'dealing',
    states: {
        dealing: {
            entry: 'startHand',
            after: { deal: [{ guard: 'noPass', target: 'playing' }, { target: 'passing' }] },
        },
        passing: {
            tags: 'passing',
            on: { PASS: { guard: 'canPass', target: 'playing', actions: 'pass' } },
        },
        playing: {
            initial: 'advancing',
            states: {
                advancing: {
                    always: [
                        { guard: 'trickFull', target: 'trickPause' },
                        { guard: 'handDone', target: '#hearts.settling' },
                        { guard: 'botsTurn', target: 'botTurn' },
                        { target: 'playerTurn' },
                    ],
                },
                botTurn: {
                    tags: 'playing',
                    after: { bot: { target: 'advancing', actions: 'botPlay' } },
                },
                playerTurn: {
                    tags: 'playing',
                    on: { PLAY: { guard: 'canPlay', target: 'advancing', actions: 'playerPlay' } },
                },
                trickPause: {
                    tags: 'playing',
                    after: { trick: { target: 'advancing', actions: 'takeTrick' } },
                },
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
 * „Сърца“ as a state machine:
 *
 *   dealing (13 each) → passing (three cards left / right / across; every fourth hand none) ─PASS→ playing
 *   playing: advancing → botTurn | playerTurn ─PLAY→ advancing; a full trick → trickPause → (taken) advancing;
 *            13 tricks → settling (the points; a moon shot) ─NEXT_HAND→ dealing  |  gameOver (100) ─NEW_GAME→ dealing
 */
export class HeartsLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
