import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { clear, createContext, down, enter, hint, newGame, up, type ConnectColoursInput, type Step } from './moves';
import type { ConnectColoursContext, ConnectColoursEmitted, ConnectColoursEvent, ConnectColoursPhase } from './types';

interface Enqueue {
    assign(assigner: () => ConnectColoursContext): void;
    emit(event: ConnectColoursEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as ConnectColoursInput, context: {} as ConnectColoursContext, events: {} as ConnectColoursEvent, emitted: {} as ConnectColoursEmitted, tags: {} as ConnectColoursPhase },
    guards: { won: ({ context }) => context.won },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, size: context.size })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        down: enqueueActions(({ context, event, enqueue }) => event.type === 'DOWN' && commit(enqueue, down(context, event.cell))),
        enter: enqueueActions(({ context, event, enqueue }) => event.type === 'ENTER' && commit(enqueue, enter(context, event.cell))),
        up: enqueueActions(({ context, enqueue }) => commit(enqueue, up(context))),
        hint: enqueueActions(({ context, enqueue }) => commit(enqueue, hint(context))),
        clear: enqueueActions(({ context, enqueue }) => commit(enqueue, clear(context))),
    },
}).createMachine({
    id: 'connect-colours',
    context: ({ input }) => createContext(input),
    initial: 'playing',
    entry: 'started',
    on: { NEW_GAME: { target: '.playing', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        playing: {
            tags: 'playing',
            always: { guard: 'won', target: 'won' },
            on: { DOWN: { actions: 'down' }, ENTER: { actions: 'enter' }, UP: { actions: 'up' }, HINT: { actions: 'hint' }, CLEAR: { actions: 'clear' } },
        },
        won: { tags: 'won' },
    },
});

/**
 * „Свържи цветовете“:  playing (DOWN / ENTER / UP draw lines, HINT lays a line, CLEAR) → won (every pair joined,
 * every square filled). NEW_GAME (any time) → a new puzzle of a level.
 */
export class ConnectColoursLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
