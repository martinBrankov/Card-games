import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, hint, newGame, pressCell, reset, type LightsOutInput, type Step } from './moves';
import type { LightsOutContext, LightsOutEmitted, LightsOutEvent, LightsOutPhase } from './types';

interface Enqueue {
    assign(assigner: () => LightsOutContext): void;
    emit(event: LightsOutEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as LightsOutInput, context: {} as LightsOutContext, events: {} as LightsOutEvent, emitted: {} as LightsOutEmitted, tags: {} as LightsOutPhase },
    guards: { won: ({ context }) => context.won },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, size: context.size, fewest: context.fewest })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        press: enqueueActions(({ context, event, enqueue }) => event.type === 'PRESS' && commit(enqueue, pressCell(context, event.cell))),
        hint: enqueueActions(({ context, enqueue }) => commit(enqueue, hint(context))),
        reset: enqueueActions(({ context, enqueue }) => commit(enqueue, reset(context))),
    },
}).createMachine({
    id: 'lights-out',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'won', target: 'won' },
            on: { PRESS: { actions: 'press' }, HINT: { actions: 'hint' }, RESET: { actions: 'reset' } },
        },
        won: { tags: 'won' },
    },
});

/**
 * „Изгаси светлините“:  playing (PRESS toggles a light and its neighbours, HINT shows the next press of a
 * fewest-presses way, RESET goes back to the start) → won (all dark). NEW_GAME (any time) → a new puzzle.
 */
export class LightsOutLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
