import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { advance, aimAt, createContext, launch, newGame, nextStage, type BricksInput, type Step } from './moves';
import type { BricksContext, BricksEmitted, BricksEvent, BricksPhase } from './types';

interface Enqueue {
    assign(assigner: () => BricksContext): void;
    emit(event: BricksEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as BricksInput, context: {} as BricksContext, events: {} as BricksEvent, emitted: {} as BricksEmitted, tags: {} as BricksPhase },
    guards: { cleared: ({ context }) => context.cleared, over: ({ context }) => context.over },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, stage: context.stage })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        aim: enqueueActions(({ context, event, enqueue }) => event.type === 'AIM' && commit(enqueue, aimAt(context, event.x))),
        launch: enqueueActions(({ context, enqueue }) => commit(enqueue, launch(context))),
        tick: enqueueActions(({ context, event, enqueue }) => event.type === 'TICK' && commit(enqueue, advance(context, event.dt))),
        next: enqueueActions(({ context, enqueue }) => commit(enqueue, nextStage(context))),
    },
}).createMachine({
    id: 'bricks',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: [
                { guard: 'cleared', target: 'cleared' },
                { guard: 'over', target: 'over' },
            ],
            on: { AIM: { actions: 'aim' }, LAUNCH: { actions: 'launch' }, TICK: { actions: 'tick' } },
        },
        cleared: { tags: 'cleared', on: { NEXT: { target: 'playing', actions: 'next' } } },
        over: { tags: 'over' },
    },
});

/**
 * „Тухлички“: playing (AIM moves the paddle, LAUNCH sends the ball, TICK every frame) → cleared (NEXT → the next
 * stage) or over (no lives left). NEW_GAME (any time) → stage 1 of a level.
 */
export class BricksLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
