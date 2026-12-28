import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { advance, createContext, duck, jump, newGame, nextStage, stageComplete, type RunnerInput, type Step } from './moves';
import type { RunnerContext, RunnerEmitted, RunnerEvent, RunnerPhase } from './types';

interface Enqueue {
    assign(assigner: () => RunnerContext): void;
    emit(event: RunnerEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as RunnerInput, context: {} as RunnerContext, events: {} as RunnerEvent, emitted: {} as RunnerEmitted, tags: {} as RunnerPhase },
    guards: { complete: ({ context }) => stageComplete(context), over: ({ context }) => context.over },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        resume: enqueueActions(({ context, enqueue }) => commit(enqueue, nextStage(context))),
        jump: enqueueActions(({ context, enqueue }) => commit(enqueue, jump(context))),
        duck: enqueueActions(({ context, enqueue }) => commit(enqueue, duck(context))),
        tick: enqueueActions(({ context, event, enqueue }) => event.type === 'TICK' && commit(enqueue, advance(context, event.dt))),
    },
}).createMachine({
    id: 'runner',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: [{ guard: 'over', target: 'over' }, { guard: 'complete', target: 'complete' }],
            on: { JUMP: { actions: 'jump' }, DUCK: { actions: 'duck' }, TICK: { actions: 'tick' } },
        },
        complete: { tags: 'complete', on: { CONTINUE: { target: 'playing', actions: 'resume' } } },
        over: { tags: 'over' },
    },
});

/** „Безкрайно бягане“: playing (JUMP and DUCK by the finger, TICK every frame) → over (the last heart lost). NEW_GAME (any time) → a new run. */
export class RunnerLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
