import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { collect, createContext, deal, judge, playOne, turnOf, type Step, type WarInput } from './moves';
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
        // the tie is seen before an automatic lead
        think: ({ context }) => (context.verdict === 'tie' ? context.rules.stepDelay : 0),
        pause: ({ context }) => {
            if (!context.table.you || !context.table.georgi) return context.rules.stepDelay;
            return context.downLeft === null ? context.rules.revealDelay : context.rules.warDelay;
        },
        collect: ({ context }) => context.rules.collectDelay,
    },

    guards: {
        botTurn: ({ context }) => turnOf(context) === 'georgi',
        rivalInWar: ({ context }) => turnOf(context) === 'georgi' && context.downLeft !== null,
        inWar: ({ context }) => context.downLeft !== null,
        pairOpen: ({ context }) => !!context.table.you && !!context.table.georgi,
        isOver: ({ context }) => context.verdict === 'over',
        isTie: ({ context }) => context.verdict === 'tie',
        hasResult: ({ context }) => context.result !== null,
    },

    actions: {
        deal: enqueueActions(({ context, enqueue }) => commit(enqueue, deal(context))),
        play: enqueueActions(({ context, enqueue }) => commit(enqueue, playOne(context))),
        judge: enqueueActions(({ context, enqueue }) => commit(enqueue, judge(context))),
        collect: enqueueActions(({ context, enqueue }) => commit(enqueue, collect(context))),
    },
}).createMachine({
    id: 'war',
    context: ({ input }) => createContext(input),
    initial: 'next',
    entry: 'deal',
    states: {
        next: {
            always: [{ guard: 'rivalInWar', target: 'rivalTie' }, { guard: 'botTurn', target: 'rivalReady' }, { guard: 'inWar', target: 'tie' }, { target: 'ready' }],
        },
        ready: { tags: 'ready', on: { FLIP: 'moving', NEW_GAME: { target: 'next', actions: 'deal' } } },
        tie: { tags: 'tie', on: { WAR: 'moving', NEW_GAME: { target: 'next', actions: 'deal' } } },
        // The other side plays: the computer by itself, another person from their own page (`online.ts`).
        rivalReady: { tags: 'busy', after: { think: 'moving' } },
        rivalTie: { tags: 'busy', after: { think: 'moving' } },

        // Only a player action or the bot's own turn can enter this state.
        moving: {
            tags: 'busy',
            entry: 'play',
            after: { pause: [{ guard: 'pairOpen', target: 'judging', actions: 'judge' }, { target: 'next' }] },
        },
        judging: {
            tags: 'busy',
            always: [{ guard: 'isOver', target: 'over' }, { guard: 'isTie', target: 'next' }, { target: 'collecting' }],
        },
        collecting: {
            tags: 'busy',
            entry: 'collect',
            after: { collect: [{ guard: 'hasResult', target: 'over' }, { target: 'next' }] },
        },

        over: { tags: 'over', on: { NEW_GAME: { target: 'ready', actions: 'deal' } } },
    },
});

/** A single-card turn machine. XState cancels pending plays when restarted or stopped. */
export class WarLogic extends GameLogic<typeof warMachine> {
    protected readonly machine = warMachine;
}
