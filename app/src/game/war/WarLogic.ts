import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { collect, createContext, deal, flip, judge, war, type Step, type WarInput } from './moves';
import type { WarContext, WarEmitted, WarEvent, WarPhase } from './types';

export type { WarInput };

interface Enqueue {
    assign(assigner: () => WarContext): void;
    emit(event: WarEmitted): void;
}

/** Apply a pure Step (the context goes in through a function so XState does not call `shuffle` as an assigner). */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const warMachine = setup({
    types: { input: {} as WarInput, context: {} as WarContext, events: {} as WarEvent, emitted: {} as WarEmitted, tags: {} as WarPhase },

    delays: {
        reveal: ({ context }) => context.rules.revealDelay,
        collect: ({ context }) => context.rules.collectDelay,
        war: ({ context }) => context.rules.warDelay,
    },

    guards: {
        isOver: ({ context }) => context.verdict === 'over',
        isTie: ({ context }) => context.verdict === 'tie',
        hasResult: ({ context }) => context.result !== null,
    },

    actions: {
        deal: enqueueActions(({ context, enqueue }) => commit(enqueue, deal(context))),
        flip: enqueueActions(({ context, enqueue }) => commit(enqueue, flip(context))),
        war: enqueueActions(({ context, enqueue }) => commit(enqueue, war(context))),
        judge: enqueueActions(({ context, enqueue }) => commit(enqueue, judge(context))),
        collect: enqueueActions(({ context, enqueue }) => commit(enqueue, collect(context))),
    },
}).createMachine({
    id: 'war',
    context: ({ input }) => createContext(input),
    initial: 'ready',
    entry: 'deal',
    states: {
        /** The main button turns the cards. */
        ready: { tags: 'ready', on: { FLIP: 'revealing', NEW_GAME: { target: 'ready', reenter: true, actions: 'deal' } } },

        /** The cards fly out; after a pause they are compared. A second tap here is ignored. */
        revealing: { tags: 'busy', entry: 'flip', after: { reveal: { target: 'judging', actions: 'judge' } } },

        judging: {
            tags: 'busy',
            always: [{ guard: 'isOver', target: 'over' }, { guard: 'isTie', target: 'tie' }, { target: 'collecting' }],
        },

        /** Equal ranks: the stake stays and the button says „Разиграй войната“. */
        tie: { tags: 'tie', on: { WAR: 'warring', NEW_GAME: { target: 'ready', actions: 'deal' } } },

        warring: { tags: 'busy', entry: 'war', after: { war: { target: 'judging', actions: 'judge' } } },

        collecting: {
            tags: 'busy',
            entry: 'collect',
            after: { collect: [{ guard: 'hasResult', target: 'over' }, { target: 'ready' }] },
        },

        over: { tags: 'over', on: { NEW_GAME: { target: 'ready', actions: 'deal' } } },
    },
});

/**
 * All of War's behaviour as a state machine:
 *
 *   ready ─FLIP→ revealing ─after→ judging ─┬ different ranks → collecting ─after→ ready (or over)
 *                                          ├ equal ranks     → tie ─WAR→ warring ─after→ judging
 *                                          └ no cards for a war / limit → over ─NEW_GAME→ ready
 *
 * `FLIP` and `WAR` are only accepted in `ready` / `tie`, so a double tap or a tap during an animation does nothing.
 * Leaving the game stops the machine, which cancels every pending delay.
 */
export class WarLogic extends GameLogic<typeof warMachine> {
    protected readonly machine = warMachine;
}
