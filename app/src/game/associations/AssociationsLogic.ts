import { assign, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { applyView, createContext, togglePick } from './moves';
import type { AssociationsContext, AssociationsEvent, AssociationsPhase } from './types';

const phaseTarget = (phase: AssociationsPhase) => ({ guard: ({ event }: { event: AssociationsEvent }) => event.type === 'VIEW' && event.view.phase === phase, target: `.${phase}`, actions: 'setView' as const });

const machine = setup({
    types: { context: {} as AssociationsContext, events: {} as AssociationsEvent, tags: {} as AssociationsPhase },
    actions: {
        setView: assign(({ context, event }) => (event.type === 'VIEW' ? applyView(context, event.view) : context)),
        pick: assign(({ context, event }) => (event.type === 'PICK' ? { picks: togglePick(context.picks, event.key) } : {})),
        hintText: assign(({ context, event }) => {
            if (event.type !== 'HINT_TEXT') return {};
            const hints: [string, string] = [...context.hints];
            hints[event.index] = event.text;
            return { hints };
        }),
        link: assign(({ event }) => (event.type === 'LINK' ? { link: event.link } : {})),
        lost: assign(({ event }) => (event.type === 'LOST' ? { lostReason: event.reason, link: 'lost' as const, view: null, picks: [] } : {})),
        reset: assign(() => createContext()),
    },
}).createMachine({
    id: 'associations',
    context: () => createContext(),
    initial: 'entry',
    on: {
        VIEW: (['lobby', 'hints', 'guess', 'reveal', 'final'] as const).map(phaseTarget),
        PICK: { actions: 'pick' },
        HINT_TEXT: { actions: 'hintText' },
        LINK: { actions: 'link' },
        LOST: { target: '.lost', actions: 'lost' },
        RESET: { target: '.entry', actions: 'reset' },
    },
    states: {
        /** Before a room: name and code (or create). */
        entry: { tags: 'entry' },
        /** The seat could not be kept; the only way on is back to the entry. */
        lost: { tags: 'lost' },
        lobby: { tags: 'lobby' },
        hints: { tags: 'hints' },
        guess: { tags: 'guess' },
        reveal: { tags: 'reveal' },
        final: { tags: 'final' },
    },
});

/**
 * The client side of „Съзвучия“ as a state machine. The rules themselves live in the server / engine – the
 * machine follows the phase of the views it receives (`VIEW`), and keeps the local, unconfirmed choice
 * (`PICK`, `HINT_TEXT`). `RESET` goes back to the entry, `LOST` shows why the seat was lost.
 */
export class AssociationsLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
