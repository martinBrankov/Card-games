import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { botPlays, createContext, mayPlay, move, newGame, type MancalaInput, type Step } from './moves';
import type { MancalaContext, MancalaEmitted, MancalaEvent, MancalaPhase } from './types';

interface Enqueue {
    assign(assigner: () => MancalaContext): void;
    emit(event: MancalaEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as MancalaInput, context: {} as MancalaContext, events: {} as MancalaEvent, emitted: {} as MancalaEmitted, tags: {} as MancalaPhase },
    delays: { botThinks: ({ context }) => context.botDelay },
    guards: {
        over: ({ context }) => context.result !== null,
        playersTurn: ({ context }) => context.turn === 1,
        canPlay: ({ context, event }) => event.type === 'SOW' && mayPlay(context, event.pit),
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level, board: context.board })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        sow: enqueueActions(({ context, enqueue }, p: { pit: number }) => commit(enqueue, move(context, p.pit))),
        botPlays: enqueueActions(({ context, enqueue }) => commit(enqueue, botPlays(context))),
    },
}).createMachine({
    id: 'mancala',
    context: ({ input }) => createContext(input),
    initial: 'turn',
    entry: 'started',
    on: { NEW_GAME: { target: '.turn', actions: { type: 'newGame', params: ({ event }) => ({ level: event.level }) } } },
    states: {
        turn: { always: [{ guard: 'over', target: 'over' }, { guard: 'playersTurn', target: 'player' }, { target: 'bot' }] },
        player: { tags: 'playerTurn', on: { SOW: { guard: 'canPlay', target: 'sowing', actions: { type: 'sow', params: ({ event }) => ({ pit: event.pit }) } } } },
        bot: { tags: 'botTurn', after: { botThinks: { target: 'sowing', actions: 'botPlays' } } },
        // the game shows the seeds moving, then says DONE
        sowing: { tags: 'sowing', on: { DONE: 'turn' } },
        over: { tags: 'over' },
    },
});

/**
 * „Манкала“ against Георги:  turn → player ─SOW→ sowing ─DONE (shown)→ turn → bot (after a moment) → sowing …
 * The last seed in one's store keeps the turn; an empty side → over. NEW_GAME (any time) → a new game of a level.
 */
export class MancalaLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
