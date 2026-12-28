import { assign, enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import {
    announceNoMove,
    botStep,
    botTakes,
    botWantsToDouble,
    canDouble,
    canStep,
    createContext,
    dropDouble,
    endTurn,
    matchOver,
    newGame,
    newMatch,
    noMoves,
    offerDouble,
    openingRoll,
    planBot,
    roll,
    step,
    takeDouble,
    turnComplete,
    undo,
    type Change,
    type TablaInput,
} from './moves';
import type { TablaContext, TablaEmitted, TablaEvent, TablaPhase } from './types';

interface Enqueue {
    assign(assigner: () => TablaContext): void;
    emit(event: TablaEmitted): void;
}

/** Apply a pure Change (the context goes in through a function: XState would call `random` as an assigner). */
function commit(enqueue: Enqueue, change: Change): void {
    enqueue.assign(() => change.context);
    for (const event of change.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as TablaInput,
        context: {} as TablaContext,
        events: {} as TablaEvent,
        emitted: {} as TablaEmitted,
        tags: {} as TablaPhase,
    },
    delays: {
        bot: ({ context }) => context.rules.botDelay,
        step: ({ context }) => context.rules.stepDelay,
    },
    guards: {
        started: ({ context }) => context.dice !== null,
        playersTurn: ({ context }) => context.turn === 'w',
        continuing: ({ context }) => context.dice !== null && context.turn === 'w',
        hasDice: ({ context }) => context.dice !== null,
        canDouble: ({ context }) => canDouble(context),
        playerMayStep: ({ context, event }) => event.type === 'STEP' && context.turn === 'w' && canStep(context, event.from, event.to),
        turnComplete: ({ context }) => turnComplete(context),
        noMoves: ({ context }) => noMoves(context),
        gameOver: ({ context }) => context.result !== null,
        matchOver: ({ context }) => matchOver(context),
        botDoubles: ({ context }) => botWantsToDouble(context),
        botTakes: ({ context }) => botTakes(context),
        botHasMoves: ({ context }) => context.botPlan.length > 0,
    },
    actions: {
        newMatch: assign(({ context }) => newMatch(context)),
        newGame: enqueueActions(({ context, enqueue }) => commit(enqueue, newGame(context))),
        openingRoll: enqueueActions(({ context, enqueue }) => commit(enqueue, openingRoll(context))),
        roll: enqueueActions(({ context, enqueue }) => commit(enqueue, roll(context))),
        step: enqueueActions(({ context, enqueue }, params: { from: number | 'bar'; to: number | 'off' }) => commit(enqueue, step(context, params.from, params.to))),
        undo: enqueueActions(({ context, enqueue }) => commit(enqueue, undo(context))),
        noMove: enqueueActions(({ context, enqueue }) => commit(enqueue, announceNoMove(context))),
        endTurn: enqueueActions(({ context, enqueue }) => commit(enqueue, endTurn(context))),
        offerDouble: enqueueActions(({ context, enqueue }) => commit(enqueue, offerDouble(context))),
        takeDouble: enqueueActions(({ context, enqueue }) => commit(enqueue, takeDouble(context))),
        dropDouble: enqueueActions(({ context, enqueue }) => commit(enqueue, dropDouble(context))),
        planBot: assign(({ context }) => planBot(context)),
        botStep: enqueueActions(({ context, enqueue }) => commit(enqueue, botStep(context))),
    },
}).createMachine({
    id: 'tabla',
    context: ({ input }) => createContext(input),
    initial: 'match',
    states: {
        match: {
            entry: 'newMatch',
            initial: 'game',
            states: {
                game: {
                    entry: 'newGame',
                    initial: 'opening',
                    states: {
                        opening: {
                            tags: 'opening',
                            after: { bot: { target: 'openingRolled', actions: 'openingRoll' } },
                        },
                        openingRolled: {
                            tags: 'opening',
                            // the starter plays the two opening dice; equal dice: throw again
                            always: [{ guard: 'started', target: 'opened' }, { target: 'opening' }],
                        },
                        opened: {
                            tags: 'opening',
                            after: { bot: [{ guard: 'playersTurn', target: 'playerMove' }, { target: 'botPlans' }] },
                        },

                        turn: {
                            always: [{ guard: 'gameOver', target: 'over' }, { guard: 'continuing', target: 'playerMove' }, { guard: 'hasDice', target: 'botRolled' }, { guard: 'playersTurn', target: 'playerRoll' }, { target: 'botThinks' }],
                        },

                        // ---- the player
                        playerRoll: {
                            tags: 'playerRoll',
                            on: {
                                ROLL: { target: 'playerMove', actions: 'roll' },
                                DOUBLE: { guard: 'canDouble', target: 'botAnswers', actions: 'offerDouble' },
                            },
                        },
                        botAnswers: {
                            tags: 'botTurn',
                            after: { bot: [{ guard: 'botTakes', target: 'playerRoll', actions: 'takeDouble' }, { target: 'over', actions: 'dropDouble' }] },
                        },
                        playerMove: {
                            tags: 'playerMove',
                            always: [{ guard: 'noMoves', target: 'passing', actions: 'noMove' }],
                            on: {
                                STEP: { guard: 'playerMayStep', actions: { type: 'step', params: ({ event }) => ({ from: event.from, to: event.to }) } },
                                UNDO: { actions: 'undo' },
                                COMMIT: { guard: 'turnComplete', target: 'turn', actions: 'endTurn' },
                            },
                        },
                        passing: {
                            tags: 'playerMove',
                            after: { step: { target: 'turn', actions: 'endTurn' } },
                        },

                        // ---- the bot
                        botThinks: {
                            tags: 'botTurn',
                            after: { bot: [{ guard: 'botDoubles', target: 'playerAnswer', actions: 'offerDouble' }, { target: 'botRolled', actions: 'roll' }] },
                        },
                        playerAnswer: {
                            tags: 'playerAnswer',
                            on: {
                                TAKE: { target: 'botThinksAgain', actions: 'takeDouble' },
                                DROP: { target: 'over', actions: 'dropDouble' },
                            },
                        },
                        botThinksAgain: {
                            tags: 'botTurn',
                            after: { bot: { target: 'botRolled', actions: 'roll' } },
                        },
                        botRolled: {
                            tags: 'botTurn',
                            after: { step: 'botPlans' },
                        },
                        botPlans: {
                            tags: 'botTurn',
                            entry: 'planBot',
                            always: [{ guard: 'botHasMoves', target: 'botMoves' }, { target: 'botPasses', actions: 'noMove' }],
                        },
                        botMoves: {
                            tags: 'botTurn',
                            after: { step: [{ guard: 'botHasMoves', target: 'botMoves', reenter: true, actions: 'botStep' }, { target: 'turn', actions: 'endTurn' }] },
                        },
                        botPasses: {
                            tags: 'botTurn',
                            after: { bot: { target: 'turn', actions: 'endTurn' } },
                        },

                        over: {
                            always: [{ guard: 'matchOver', target: '#tabla.matchOver' }, { target: 'waiting' }],
                        },
                        waiting: {
                            tags: 'gameOver',
                            on: { NEXT_GAME: '#tabla.match.game' },
                        },
                    },
                },
            },
        },
        matchOver: {
            tags: 'matchOver',
            on: { NEW_MATCH: 'match' },
        },
    },
});

/**
 * A tabla (backgammon) match against the bot, to `rules.target` points:
 *
 *   game: opening (one die each; the higher starts with both) → turn …
 *     player: playerRoll (ROLL, or DOUBLE → the bot takes / drops) → playerMove (STEP, UNDO,
 *             COMMIT when the roll is played; no move → passes)
 *     bot:    botThinks (doubles → playerAnswer TAKE / DROP) → rolls → moves one checker at a time
 *   → over: points × cube (×2 „марс“, ×3 when also on the bar / in the winner's home)
 *   → waiting ─NEXT_GAME→ game, or matchOver ─NEW_MATCH→ match
 */
export class TablaLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
