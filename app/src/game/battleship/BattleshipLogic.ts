import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botFires, botTarget, canTarget, createContext, fleetReady, moveShip, newGame, placeShip, playerFires, randomizeFleet, rotate, rotateShip, selectShip, setTarget, type BattleshipInput, type Step } from './moves';
import type { BattleshipContext, BattleshipEmitted, BattleshipEvent, BattleshipPhase } from './types';

interface Enqueue {
    assign(assigner: () => BattleshipContext): void;
    emit(event: BattleshipEmitted): void;
}

/** Apply a pure Step: new context + its announcements. */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as BattleshipInput,
        context: {} as BattleshipContext,
        events: {} as BattleshipEvent,
        emitted: {} as BattleshipEmitted,
        tags: {} as BattleshipPhase,
    },

    delays: {
        botThinks: ({ context }) => context.rules.botDelay,
    },

    guards: {
        fleetReady: ({ context }) => fleetReady(context),
        hasAim: ({ context }) => context.target !== null && canTarget(context, context.target),
        canAim: ({ context, event }) => event.type === 'TARGET' && canTarget(context, event.cell),
        over: ({ context }) => context.winner !== null,
    },

    actions: {
        newGame: enqueueActions(({ context, enqueue }) => commit(enqueue, newGame(context))),
        select: enqueueActions(({ context, event, enqueue }) => event.type === 'SELECT_SHIP' && commit(enqueue, selectShip(context, event.slot))),
        rotate: enqueueActions(({ context, enqueue }) => commit(enqueue, rotate(context))),
        place: enqueueActions(({ context, event, enqueue }) => event.type === 'PLACE' && commit(enqueue, placeShip(context, event.cell))),
        moveShip: enqueueActions(({ context, event, enqueue }) => event.type === 'MOVE_SHIP' && commit(enqueue, moveShip(context, event.slot, event.row, event.col))),
        rotateShip: enqueueActions(({ context, event, enqueue }) => event.type === 'ROTATE_SHIP' && commit(enqueue, rotateShip(context, event.slot))),
        randomize: enqueueActions(({ context, enqueue }) => commit(enqueue, randomizeFleet(context))),
        aim: enqueueActions(({ context, event, enqueue }) => event.type === 'TARGET' && commit(enqueue, setTarget(context, event.cell))),
        playerFires: enqueueActions(({ context, enqueue }) => commit(enqueue, playerFires(context))),
        botFires: enqueueActions(({ context, enqueue }) => commit(enqueue, botFires(context))),
    },
}).createMachine({
    id: 'battleship',
    context: ({ input }) => createContext(input),
    initial: 'placing',
    on: {
        // a new game from any state: leaving a state cancels the bot's waiting turn
        NEW_GAME: { target: '.placing', reenter: true, actions: 'newGame' },
    },
    states: {
        placing: {
            tags: 'placing',
            on: {
                SELECT_SHIP: { actions: 'select' },
                ROTATE: { actions: 'rotate' },
                PLACE: { actions: 'place' },
                MOVE_SHIP: { actions: 'moveShip' },
                ROTATE_SHIP: { actions: 'rotateShip' },
                RANDOMIZE: { actions: 'randomize' },
                START: { guard: 'fleetReady', target: 'playerTurn' },
            },
        },
        playerTurn: {
            tags: 'playerTurn',
            on: {
                TARGET: { guard: 'canAim', actions: 'aim' },
                FIRE: { guard: 'hasAim', target: 'afterPlayerShot', actions: 'playerFires' },
            },
        },
        afterPlayerShot: {
            always: [{ guard: 'over', target: 'over' }, { target: 'botTurn' }],
        },
        botTurn: {
            tags: 'botTurn',
            always: { guard: ({ context }) => !!context.rules.waitForImpact, target: 'incoming' },
            after: { botThinks: { target: 'afterBotShot', actions: 'botFires' } },
        },
        incoming: {
            tags: 'botTurn',
            entry: enqueueActions(({ context, enqueue }) => {
                const incoming = botTarget(context);
                enqueue.assign(() => ({ incoming }));
            }),
            on: { BOT_IMPACT: { target: 'afterBotShot', actions: 'botFires' } },
        },
        afterBotShot: {
            always: [{ guard: 'over', target: 'over' }, { target: 'playerTurn' }],
        },
        over: {
            tags: 'over',
        },
    },
});

/**
 * „Морска битка“ against the bot Георги, as a state machine:
 *
 *   placing (SELECT_SHIP / ROTATE / PLACE / MOVE_SHIP (drag) / ROTATE_SHIP (tap on a ship) / RANDOMIZE; START when the fleet is valid)
 *     → playerTurn (TARGET moves the aim; FIRE shoots it) → botTurn (one shot after a delay) → playerTurn …
 *     → over (a whole fleet is sunk)
 *   NEW_GAME from any state goes back to placing with clean shots and a new fleet for Георги.
 *
 * Every shot passes the turn; the aim alone never does.
 */
export class BattleshipLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
