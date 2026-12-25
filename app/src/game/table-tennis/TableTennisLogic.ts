import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { advance, aimAt, createContext, newGame, serve, type Step, type TableTennisInput } from './moves';
import type { TableTennisContext, TableTennisEmitted, TableTennisEvent, TableTennisPhase } from './types';

interface Enqueue {
    assign(assigner: () => TableTennisContext): void;
    emit(event: TableTennisEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: { input: {} as TableTennisInput, context: {} as TableTennisContext, events: {} as TableTennisEvent, emitted: {} as TableTennisEmitted, tags: {} as TableTennisPhase },
    guards: { won: ({ context }) => context.winner === 'player', lost: ({ context }) => context.winner === 'bot' },
    actions: {
        started: enqueueActions(({ context, enqueue }) => enqueue.emit({ type: 'started', level: context.level })),
        newGame: enqueueActions(({ context, enqueue }, p: { level: string }) => commit(enqueue, newGame(context, p.level))),
        aim: enqueueActions(({ context, event, enqueue }) => event.type === 'AIM' && commit(enqueue, aimAt(context, event.x, event.y))),
        serve: enqueueActions(({ context, enqueue }) => commit(enqueue, serve(context))),
        tick: enqueueActions(({ context, event, enqueue }) => event.type === 'TICK' && commit(enqueue, advance(context, event.dt))),
    },
}).createMachine({
    id: 'table-tennis',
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
            on: { AIM: { actions: 'aim' }, SERVE: { actions: 'serve' }, TICK: { actions: 'tick' } },
        },
        won: { tags: 'won' },
        lost: { tags: 'lost' },
    },
});

/**
 * „Тенис на маса“: playing (AIM moves the paddle, SERVE when it is the player's, TICK every frame) → won / lost
 * (11 points, two clear). NEW_GAME (any time) → 0 : 0 at a level.
 */
export class TableTennisLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
    /** Between the server's pictures the rally goes on here by the same rules. */
    protected override readonly atOnce = { AIM: 33, TICK: false } as const;

    /** The own bat is where the finger is, not where the server last saw it. */
    protected override keep(own: TableTennisContext | null, next: TableTennisContext): TableTennisContext {
        return own && !own.winner && !next.winner ? { ...next, player: own.player, target: own.target } : next;
    }
}
