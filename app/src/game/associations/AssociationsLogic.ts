import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { applyView, canConfirm, confirm, createContext, tap, typeClue, type AssociationsContext, type AssociationsEmitted, type AssociationsEvent, type Step } from './moves';
import type { Phase } from './server/protocol';

export type AssociationsTag = 'outside' | Phase;

interface Enqueue {
    assign(assigner: () => AssociationsContext): void;
    emit(event: AssociationsEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const phaseIs = (phase: Phase) => ({ event }: { event: AssociationsEvent }) => event.type === 'VIEW' && event.view.phase === phase;

const viewTargets = [
    { guard: 'toLobby', target: '#associations.room.lobby', actions: 'view' },
    { guard: 'toClue', target: '#associations.room.clue', actions: 'view' },
    { guard: 'toGuess', target: '#associations.room.guess', actions: 'view' },
    { guard: 'toReveal', target: '#associations.room.reveal', actions: 'view' },
    { guard: 'toOver', target: '#associations.room.over', actions: 'view' },
] as const;

const associationsMachine = setup({
    types: { input: {} as object, context: {} as AssociationsContext, events: {} as AssociationsEvent, emitted: {} as AssociationsEmitted, tags: {} as AssociationsTag },
    guards: {
        toLobby: phaseIs('lobby'),
        toClue: phaseIs('clue'),
        toGuess: phaseIs('guess'),
        toReveal: phaseIs('reveal'),
        toOver: phaseIs('over'),
        canConfirm: ({ context }) => canConfirm(context),
    },
    actions: {
        view: enqueueActions(({ context, event, enqueue }) => event.type === 'VIEW' && commit(enqueue, applyView(context, event.view))),
        tap: enqueueActions(({ context, event, enqueue }) => event.type === 'TAP' && commit(enqueue, tap(context, event.card))),
        clue: enqueueActions(({ context, event, enqueue }) => event.type === 'CLUE' && commit(enqueue, typeClue(context, event.index, event.text))),
        confirm: enqueueActions(({ context, enqueue }) => commit(enqueue, confirm(context))),
        reset: enqueueActions(({ enqueue }) => commit(enqueue, { context: createContext(), events: [] })),
    },
}).createMachine({
    id: 'associations',
    context: () => createContext(),
    initial: 'outside',
    states: {
        /** Name, create / join a room. */
        outside: { tags: 'outside', on: { VIEW: [...viewTargets] } },
        /** In a room: the phase always follows the server's view. */
        room: {
            initial: 'lobby',
            on: { VIEW: [...viewTargets], LEFT: { target: 'outside', actions: 'reset' } },
            states: {
                lobby: { tags: 'lobby' },
                clue: { tags: 'clue', on: { TAP: { actions: 'tap' }, CLUE: { actions: 'clue' }, CONFIRM: { guard: 'canConfirm', actions: 'confirm' } } },
                guess: { tags: 'guess', on: { TAP: { actions: 'tap' }, CONFIRM: { guard: 'canConfirm', actions: 'confirm' } } },
                reveal: { tags: 'reveal' },
                over: { tags: 'over' },
            },
        },
    },
});

/**
 * The client side of „Съзвучия“. The server decides everything; this machine only follows its views
 * (one state per phase) and keeps what the player does before confirming:
 *
 *   outside ─VIEW→ room.lobby | clue | guess | reveal | over  (any VIEW moves to its phase) ─LEFT→ outside
 *   clue / guess: TAP (choose 1 and 2), CLUE (leader's text), CONFIRM → emits the request for the server
 */
export class AssociationsLogic extends GameLogic<typeof associationsMachine> {
    protected readonly machine = associationsMachine;
}
