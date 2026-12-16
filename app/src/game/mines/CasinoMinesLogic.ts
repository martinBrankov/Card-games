import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { betStep, broke, cash, createContext, open, refill, setMines, start, type CasinoMinesInput, type Step } from './moves';
import type { CasinoMinesContext, CasinoMinesEmitted, CasinoMinesEvent, CasinoMinesPhase } from './types';

interface Enqueue {
    assign(assigner: () => CasinoMinesContext): void;
    emit(event: CasinoMinesEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as CasinoMinesInput,
        context: {} as CasinoMinesContext,
        events: {} as CasinoMinesEvent,
        emitted: {} as CasinoMinesEmitted,
        tags: {} as CasinoMinesPhase,
    },
    guards: {
        canStart: ({ context, event }) => event.type === 'START' && context.balance >= context.bet &&
            event.mines.length === context.mineCount && new Set(event.mines).size === context.mineCount &&
            event.mines.every(i => Number.isInteger(i) && i >= 0 && i < context.size ** 2),
        over: ({ context }) => !context.playing,
        broke: ({ context }) => broke(context),
    },
    actions: {
        start: enqueueActions(({ context, event, enqueue }) => event.type === 'START' && commit(enqueue, start(context, event.mines))),
        denied: enqueueActions(({ enqueue }) => enqueue.emit({ type: 'denied' })),
        open: enqueueActions(({ context, event, enqueue }) => event.type === 'OPEN' && commit(enqueue, open(context, event.index))),
        cash: enqueueActions(({ context, enqueue }) => commit(enqueue, cash(context))),
        betStep: enqueueActions(({ context, event, enqueue }) => event.type === 'BET_STEP' && commit(enqueue, betStep(context, event.step))),
        setMines: enqueueActions(({ context, event, enqueue }) => event.type === 'SET_MINES' && commit(enqueue, setMines(context, event.count, event.size))),
        refill: enqueueActions(({ context, enqueue }) => commit(enqueue, refill(context))),
    },
}).createMachine({
    id: 'mines',
    context: ({ input }) => createContext(input),
    initial: 'check',
    states: {
        check: { always: [{ guard: 'broke', target: 'broke' }, { target: 'idle' }] },
        idle: {
            tags: 'idle',
            on: {
                START: [{ guard: 'canStart', target: 'playing', actions: 'start' }, { actions: 'denied' }],
                BET_STEP: { actions: 'betStep' },
                SET_MINES: { actions: 'setMines' },
            },
        },
        playing: {
            tags: 'playing',
            on: { OPEN: { target: 'afterOpen', actions: 'open' }, CASH: { target: 'check', actions: 'cash' } },
        },
        afterOpen: { always: [{ guard: 'over', target: 'check' }, { target: 'playing' }] },
        broke: {
            tags: 'broke',
            on: { REFILL: { target: 'idle', actions: 'refill' }, BET_STEP: { actions: 'betStep' }, SET_MINES: { actions: 'setMines' } },
        },
    },
});

/**
 * „Мини“ as a state machine:
 *
 *   idle ─START (the bet, the mines hidden)→ playing ─OPEN→ playing (safe) | idle (a mine, or the last safe tile cashed)
 *                                                    ─CASH→ idle  · no chips → broke ─REFILL→ idle
 */
export class CasinoMinesLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
