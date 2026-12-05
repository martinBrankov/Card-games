import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { HUMAN } from './rules';
import { botMove, canDraw, canEndTurn, createContext, deal, draw, endTurn, isOver, legalIds, play, type Step } from './moves';
import type { RunesContext, RunesEmitted, RunesEvent, RunesInput, RunesPhase } from './types';

/** The bits of XState's `enqueue` that a Step needs. */
interface Enqueue {
    assign(assigner: () => RunesContext): void;
    emit(event: RunesEmitted): void;
}

/** Apply a pure Step: new context + its announcements. */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const runesMachine = setup({
    types: {
        input: {} as RunesInput,
        context: {} as RunesContext,
        events: {} as RunesEvent,
        emitted: {} as RunesEmitted,
        tags: {} as RunesPhase,
    },
    delays: {
        bot: ({ context }) => context.botDelay,
    },
    guards: {
        over: ({ context }) => isOver(context),
        humanEcho: ({ context }) => context.turn === HUMAN && context.echo !== null,
        humanTurn: ({ context }) => context.turn === HUMAN,
        validPlay: ({ context, event }) => event.type === 'PLAY' && legalIds(context, event.seat).includes(event.id),
        validDraw: ({ context, event }) => event.type === 'DRAW' && canDraw(context, event.seat),
        validEnd: ({ context, event }) => event.type === 'END_TURN' && canEndTurn(context, event.seat),
    },
    actions: {
        deal: enqueueActions(({ context, enqueue }) => commit(enqueue, deal(context))),
        play: enqueueActions(({ context, event, enqueue }) => {
            if (event.type === 'PLAY') commit(enqueue, play(context, event.seat, event.id));
        }),
        draw: enqueueActions(({ context, event, enqueue }) => {
            if (event.type === 'DRAW') commit(enqueue, draw(context, event.seat));
        }),
        endTurn: enqueueActions(({ context, event, enqueue }) => {
            if (event.type === 'END_TURN') commit(enqueue, endTurn(context, event.seat));
        }),
        botMove: enqueueActions(({ context, enqueue }) => commit(enqueue, botMove(context))),
    },
}).createMachine({
    id: 'runes',
    context: ({ input }) => createContext(input),
    initial: 'dealing',
    // a new round from anywhere: leaving a state cancels its pending delay, so no late bot move survives
    on: { NEW_ROUND: { target: '.dealing' } },
    states: {
        dealing: {
            entry: 'deal',
            always: 'deciding',
        },
        /** Whose move is it – or is the round over? */
        deciding: {
            always: [{ guard: 'over', target: 'over' }, { guard: 'humanEcho', target: 'echo' }, { guard: 'humanTurn', target: 'human' }, { target: 'bot' }],
        },
        human: {
            tags: ['humanTurn'],
            on: {
                PLAY: { guard: 'validPlay', actions: 'play', target: 'deciding' },
                DRAW: { guard: 'validDraw', actions: 'draw', target: 'deciding' },
            },
        },
        /** „Ехо“: one more normal card of the same colour, or „Край на хода“. */
        echo: {
            tags: ['humanEcho'],
            on: {
                PLAY: { guard: 'validPlay', actions: 'play', target: 'deciding' },
                END_TURN: { guard: 'validEnd', actions: 'endTurn', target: 'deciding' },
            },
        },
        bot: {
            tags: ['botTurn'],
            after: { bot: { actions: 'botMove', target: 'deciding' } },
        },
        over: { tags: ['roundOver'] },
    },
});

/** The behaviour of „Руни“: deal, then match colour or symbol in turn until a hand is empty (or four skips = tie). */
export class RunesLogic extends GameLogic<typeof runesMachine> {
    protected readonly machine = runesMachine;
}

export type { RunesContext, RunesEmitted, RunesEvent, RunesInput, RunesPhase } from './types';
