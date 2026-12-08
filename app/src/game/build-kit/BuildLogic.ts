import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, failed, passed, refusal, setCost, startLevel, test, type BuildContext, type BuildEmitted, type BuildEvent, type BuildInput, type BuildPhase, type Step } from './moves';

interface Enqueue {
    assign(assigner: () => BuildContext): void;
    emit(event: BuildEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as BuildInput,
        context: {} as BuildContext,
        events: {} as BuildEvent,
        emitted: {} as BuildEmitted,
        tags: {} as BuildPhase,
    },
    guards: {
        ready: ({ context }) => refusal(context) === null,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'level', level: context.level })),
        cost: enqueueActions(({ context, event, enqueue }) => event.type === 'COST' && commit(enqueue, setCost(context, event.cost))),
        test: enqueueActions(({ context, enqueue }) => commit(enqueue, test(context))),
        passed: enqueueActions(({ context, enqueue }) => commit(enqueue, passed(context))),
        failed: enqueueActions(({ context, event, enqueue }) => event.type === 'FAILED' && commit(enqueue, failed(context, event.reason))),
        next: enqueueActions(({ context, enqueue }) => commit(enqueue, startLevel(context, context.level + 1))),
        play: enqueueActions(({ context, event, enqueue }) => event.type === 'PLAY' && commit(enqueue, startLevel(context, event.level))),
    },
}).createMachine({
    id: 'build',
    context: ({ input }) => createContext(input),
    initial: 'building',
    entry: 'started',
    on: {
        PLAY: { target: '.building', actions: 'play' },
    },
    states: {
        building: {
            tags: 'building',
            on: {
                COST: { actions: 'cost' },
                TEST: [{ guard: 'ready', target: 'testing', actions: 'test' }, { actions: 'test' }],
            },
        },
        testing: {
            tags: 'testing',
            on: {
                PASSED: { target: 'won', actions: 'passed' },
                FAILED: { target: 'failed', actions: 'failed' },
                EDIT: 'building',
            },
        },
        won: { tags: 'won', on: { EDIT: 'building', NEXT: { target: 'building', actions: 'next' } } },
        failed: { tags: 'failed', on: { EDIT: 'building' } },
    },
});

/**
 * A building game as a state machine (Мостостроител, Земетресение, Рампа): building (COST as the design
 * changes; TEST when it fits the budget) → testing (the game runs the physics and says PASSED / FAILED;
 * EDIT stops it) → won (stars, the next level opens; NEXT) or failed → EDIT → building. PLAY any time.
 */
export class BuildLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
