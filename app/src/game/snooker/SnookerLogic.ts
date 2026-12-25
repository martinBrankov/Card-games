import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, newGame, settle, shoot, type SnookerInput, type Step } from './moves';
import { levelOf } from './rules';
import type { SnookerContext, SnookerEmitted, SnookerEvent, SnookerPhase } from './types';

interface Enqueue {
    assign(assigner: () => SnookerContext): void;
    emit(event: SnookerEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as SnookerInput,
        context: {} as SnookerContext,
        events: {} as SnookerEvent,
        emitted: {} as SnookerEmitted,
        tags: {} as SnookerPhase,
    },
    guards: {
        over: ({ context }) => context.winner !== null,
        playerTurn: ({ context }) => context.turn === 'player',
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, reds: levelOf(context.level).reds })),
        turn: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'turn', turn: context.turn, on: context.on, ballInHand: context.ballInHand })),
        shoot: enqueueActions(({ context, event, enqueue }) => event.type === 'SHOOT' && commit(enqueue, shoot(context, event.shot))),
        settle: enqueueActions(({ context, event, enqueue }) => event.type === 'SETTLED' && commit(enqueue, settle(event.balls ? { ...context, balls: event.balls } : context, event.result))),
        newGame: enqueueActions(({ event, enqueue }) => event.type === 'NEW_GAME' && commit(enqueue, newGame(event.level))),
    },
}).createMachine({
    id: 'snooker',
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
 * „Снукър“ as a state machine: player / bot (SHOOT) → rolling (SETTLED with what the physics saw: balls potted,
 * first ball hit, in-off) → points, fouls and whose turn by the snooker rules (`settle`) → … → over (the black,
 * last). NEW_GAME any time. The rolling itself is physics (`table.ts`); Георги's shot comes from `bot.ts`.
 */
export class SnookerLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
