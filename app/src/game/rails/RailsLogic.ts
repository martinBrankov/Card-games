import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { arrived, createContext, isJoined, openPuzzle, turn, type RailsContext, type RailsEmitted, type RailsEvent, type RailsInput, type RailsPhase, type Step } from './moves';

interface Enqueue {
    assign(assigner: () => RailsContext): void;
    emit(event: RailsEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as RailsInput,
        context: {} as RailsContext,
        events: {} as RailsEvent,
        emitted: {} as RailsEmitted,
        tags: {} as RailsPhase,
    },
    guards: {
        joined: ({ context }) => isJoined(context),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'puzzle', mode: context.mode, number: context.number })),
        turn: enqueueActions(({ context, event, enqueue }) => event.type === 'TURN' && commit(enqueue, turn(context, event.x, event.y))),
        arrived: enqueueActions(({ context, enqueue }) => commit(enqueue, arrived(context))),
        next: enqueueActions(({ context, enqueue }) => commit(enqueue, openPuzzle(context.mode, context.number + 1, context.solved))),
        retry: enqueueActions(({ context, enqueue }) => commit(enqueue, openPuzzle(context.mode, context.number, context.solved))),
        play: enqueueActions(({ context, event, enqueue }) => event.type === 'PLAY' && commit(enqueue, openPuzzle(event.mode, context.solved[event.mode] + 1, context.solved))),
    },
}).createMachine({
    id: 'rails',
    context: ({ input }) => createContext(input),
    initial: 'turning',
    entry: 'started',
    on: {
        PLAY: { target: '.turning', actions: 'play' },
        RETRY: { target: '.turning', actions: 'retry' },
    },
    states: {
        turning: { tags: 'turning', always: { guard: 'joined', target: 'riding' }, on: { TURN: { actions: 'turn' } } },
        riding: { tags: 'riding', on: { ARRIVED: { target: 'won', actions: 'arrived' } } },
        won: { tags: 'won', on: { NEXT: { target: 'turning', actions: 'next' } } },
    },
});

/**
 * „Релси“ as a state machine: turning (TURN turns a tile; when the track joins → riding) → riding (the game
 * runs the train; ARRIVED) → won (stars for few taps; NEXT – the next puzzle of the mode). PLAY a mode /
 * RETRY the puzzle any time.
 */
export class RailsLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
