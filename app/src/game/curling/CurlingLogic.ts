import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { createContext, newGame, sweep, throwStone, thrown, type CurlingInput, type Step } from './moves';
import type { CurlingContext, CurlingEmitted, CurlingEvent, CurlingPhase } from './types';

interface Enqueue {
    assign(assigner: () => CurlingContext): void;
    emit(event: CurlingEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as CurlingInput, context: {} as CurlingContext, events: {} as CurlingEvent, emitted: {} as CurlingEmitted, tags: {} as CurlingPhase },
    guards: { won: ({ context }) => context.winner === 'player', lost: ({ context }) => context.winner === 'bot' },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        throwStone: enqueueActions(({ context, event, enqueue }) => event.type === 'THROW' && commit(enqueue, throwStone(context, event.throw, event.at))),
        sweep: enqueueActions(({ context, event, enqueue }) => event.type === 'SWEEP' && commit(enqueue, sweep(context, event.on, event.frame))),
        thrown: enqueueActions(({ context, event, enqueue }) => event.type === 'THROWN' && commit(enqueue, thrown(context, event.stones))),
    },
}).createMachine({
    id: 'curling',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: [
                { guard: 'won', target: 'won' },
                { guard: 'lost', target: 'lost' },
            ],
            on: { THROWN: { actions: 'thrown' }, THROW: { actions: 'throwStone' }, SWEEP: { actions: 'sweep' } },
        },
        won: { tags: 'won' },
        lost: { tags: 'lost' },
    },
});

/**
 * „Кърлинг“: playing (THROWN – the stones in play after each throw; the bot's throws are planned in the steps) →
 * won / lost (after four ends, or an extra one). NEW_GAME (any time) → end 1 at a level.
 */
export class CurlingLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
