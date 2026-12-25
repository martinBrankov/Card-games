import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, newGame, settle, shoot, type BilliardsInput, type Step } from './moves';
import type { BilliardsContext, BilliardsEmitted, BilliardsEvent, BilliardsPhase } from './types';

interface Enqueue {
    assign(assigner: () => BilliardsContext): void;
    emit(event: BilliardsEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as BilliardsInput,
        context: {} as BilliardsContext,
        events: {} as BilliardsEvent,
        emitted: {} as BilliardsEmitted,
        tags: {} as BilliardsPhase,
    },
    guards: {
        over: ({ context }) => context.winner !== null,
        playerTurn: ({ context }) => context.turn === 'player',
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        turn: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'turn', turn: context.turn, ballInHand: context.ballInHand })),
        shoot: enqueueActions(({ context, event, enqueue }) => event.type === 'SHOOT' && commit(enqueue, shoot(context, event.shot))),
        settle: enqueueActions(({ context, event, enqueue }) => event.type === 'SETTLED' && commit(enqueue, settle(event.balls ? { ...context, balls: event.balls } : context, event.result))),
        newGame: enqueueActions(({ event, enqueue }) => event.type === 'NEW_GAME' && commit(enqueue, newGame(event.level))),
    },
}).createMachine({
    id: 'billiards',
    context: ({ input }) => createContext(input),
    initial: 'turn',
    entry: 'started',
    on: {
        NEW_GAME: { target: '.turn', actions: 'newGame' },
    },
    states: {
        turn: { always: [{ guard: 'over', target: 'over' }, { guard: 'playerTurn', target: 'player' }, { target: 'bot' }] },
        player: { tags: 'player', entry: 'turn', on: { SHOOT: { target: 'rolling', actions: 'shoot' } } },
        bot: { tags: 'bot', entry: 'turn', on: { SHOOT: { target: 'rolling', actions: 'shoot' } } },
        rolling: { tags: 'rolling', on: { SETTLED: { target: 'turn', actions: 'settle' } } },
        over: { tags: 'over' },
    },
});

/**
 * „Билярд“ as a state machine: player / bot (SHOOT) → rolling (SETTLED with what the physics saw: balls
 * potted, first ball hit, scratch) → whose turn by the eight-ball rules (`settle`) → … → over (the 8 fell).
 * NEW_GAME any time. The rolling itself is physics (`table.ts`); Георги's shot comes from `bot.ts`.
 */
export class BilliardsLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
