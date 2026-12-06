import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botPlays, createContext, mayPlay, move, newGame, pass, type GoInput, type Step } from './moves';
import type { GoContext, GoEmitted, GoEvent, GoPhase } from './types';

interface Enqueue {
    assign(assigner: () => GoContext): void;
    emit(event: GoEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as GoInput, context: {} as GoContext, events: {} as GoEvent, emitted: {} as GoEmitted, tags: {} as GoPhase },
    delays: { botThinks: ({ context }) => context.botDelay },
    guards: {
        over: ({ context }) => context.result !== null,
        playersTurn: ({ context }) => context.turn === 1,
        canPlay: ({ context, event }) => event.type === 'PLAY' && mayPlay(context, event.point),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        play: enqueueActions(({ context, enqueue }, p: { point: number }) => commit(enqueue, move(context, p.point))),
        illegal: enqueueActions(({ enqueue }, p: { point: number }) => enqueue.emit({ type: 'illegal', point: p.point })),
        pass: enqueueActions(({ context, enqueue }) => commit(enqueue, pass(context))),
        botPlays: enqueueActions(({ context, enqueue }) => commit(enqueue, botPlays(context))),
    },
}).createMachine({
    id: 'go',
    context: ({ input }) => createContext(input),
    initial: 'turn',
    entry: 'started',
    on: { NEW_GAME: { target: '.turn', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        turn: { always: [{ guard: 'over', target: 'over' }, { guard: 'playersTurn', target: 'player' }, { target: 'bot' }] },
        player: {
            tags: 'playerTurn',
            on: {
                PLAY: [
                    { guard: 'canPlay', target: 'turn', actions: { type: 'play', params: ({ event }) => ({ point: event.point }) } },
                    { actions: { type: 'illegal', params: ({ event }) => ({ point: event.point }) } },
                ],
                PASS: { target: 'turn', actions: 'pass' },
            },
        },
        bot: { tags: 'botTurn', after: { botThinks: { target: 'turn', actions: 'botPlays' } } },
        over: { tags: 'over' },
    },
});

/**
 * „Го“ against Георги:  turn → player ─PLAY (allowed) / PASS→ turn → bot (after a moment: a stone or a pass) → turn …
 * Two passes in a row → over (area + komi). NEW_GAME (any time) → a new game of a level.
 */
export class GoLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
