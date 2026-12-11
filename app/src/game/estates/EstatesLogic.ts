import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botTurn, build, buy, createContext, mayBuild, mayBuy, mayRoll, newGame, roll, skip, type EstatesInput, type Step } from './moves';
import type { EstatesContext, EstatesEmitted, EstatesEvent, EstatesPhase } from './types';

interface Enqueue {
    assign(assigner: () => EstatesContext): void;
    emit(event: EstatesEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as EstatesInput, context: {} as EstatesContext, events: {} as EstatesEvent, emitted: {} as EstatesEmitted, tags: {} as EstatesPhase },
    delays: { botThinks: ({ context }) => context.botDelay },
    guards: {
        over: ({ context }) => context.result !== null,
        playerRolls: ({ context }) => context.turn === 'player' && context.phase === 'roll',
        playerBuys: ({ context }) => context.turn === 'player' && context.phase === 'buy',
        canRoll: ({ context }) => mayRoll(context, 'player'),
        canBuy: ({ context }) => mayBuy(context, 'player'),
        canBuild: ({ context, event }) => event.type === 'BUILD' && mayBuild(context, 'player', event.space),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        roll: enqueueActions(({ context, event, enqueue }) => event.type === 'ROLL' && commit(enqueue, roll(context, 'player', event.dice))),
        buy: enqueueActions(({ context, enqueue }) => commit(enqueue, buy(context, 'player'))),
        skip: enqueueActions(({ context, enqueue }) => commit(enqueue, skip(context, 'player'))),
        build: enqueueActions(({ context, event, enqueue }) => event.type === 'BUILD' && commit(enqueue, build(context, 'player', event.space))),
        botTurn: enqueueActions(({ context, enqueue }) => commit(enqueue, botTurn(context))),
        deny: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'denied' })),
    },
}).createMachine({
    id: 'estates',
    context: ({ input }) => createContext(input),
    initial: 'turn',
    entry: 'started',
    on: { NEW_GAME: { target: '.turn', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        turn: { always: [{ guard: 'over', target: 'over' }, { guard: 'playerRolls', target: 'roll' }, { guard: 'playerBuys', target: 'buy' }, { target: 'bot' }] },
        roll: {
            tags: 'playerRoll',
            on: {
                ROLL: [{ guard: 'canRoll', target: 'turn', actions: 'roll' }, { actions: 'deny' }],
                BUILD: [{ guard: 'canBuild', actions: 'build' }, { actions: 'deny' }],
            },
        },
        buy: {
            tags: 'playerBuy',
            on: {
                BUY: [{ guard: 'canBuy', target: 'turn', actions: 'buy' }, { actions: 'deny' }],
                SKIP: { target: 'turn', actions: 'skip' },
            },
        },
        bot: { tags: 'botTurn', after: { botThinks: { target: 'turn', actions: 'botTurn' } } },
        over: { tags: 'over' },
    },
});

/**
 * „Игра с имоти“ against Георги:  turn → roll (BUILD houses, ROLL) → turn → buy (BUY / SKIP on a free
 * town) → turn → bot (his whole turn after a moment) → turn … → over (a bankruptcy, or the richer after
 * the rounds). NEW_GAME (any time) → a new game.
 */
export class EstatesLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
