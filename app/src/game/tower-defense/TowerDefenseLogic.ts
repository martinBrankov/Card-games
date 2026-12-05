import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { build, canStartWave, createContext, pause, restart, resume, select, startWave, tick, type Step } from './rules';
import type { TowerDefenseContext, TowerDefenseEmitted, TowerDefenseEvent, TowerDefenseInput, TowerDefensePhase } from './types';

interface Enqueue {
    assign(assigner: () => TowerDefenseContext): void;
    emit(event: TowerDefenseEmitted): void;
}

/** Apply a pure Step: new context + its announcements. */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as TowerDefenseInput,
        context: {} as TowerDefenseContext,
        events: {} as TowerDefenseEvent,
        emitted: {} as TowerDefenseEmitted,
        tags: {} as TowerDefensePhase,
    },

    guards: {
        lost: ({ context }) => context.outcome === 'lost',
        won: ({ context }) => context.outcome === 'won',
        waveDone: ({ context }) => context.running === null,
        mayStart: ({ context }) => canStartWave(context),
        resumeToWave: ({ context }) => context.pausedIn === 'wave',
    },

    actions: {
        reset: enqueueActions(({ context, enqueue }) => commit(enqueue, restart(context))),
        select: enqueueActions(({ context, enqueue }, params: { kind: string | null }) => commit(enqueue, select(context, params.kind))),
        cancel: enqueueActions(({ context, enqueue }) => commit(enqueue, select(context, null))),
        build: enqueueActions(({ context, enqueue }, params: { pad: number }) => commit(enqueue, build(context, params.pad))),
        startWave: enqueueActions(({ context, enqueue }) => commit(enqueue, startWave(context))),
        tick: enqueueActions(({ context, enqueue }) => commit(enqueue, tick(context))),
        pauseReady: enqueueActions(({ context, enqueue }) => commit(enqueue, pause(context, 'ready'))),
        pauseWave: enqueueActions(({ context, enqueue }) => commit(enqueue, pause(context, 'wave'))),
        resume: enqueueActions(({ context, enqueue }) => commit(enqueue, resume(context))),
    },
}).createMachine({
    id: 'towerDefense',
    context: ({ input }) => createContext(input),
    initial: 'starting',
    on: {
        RESTART: { target: '.starting', reenter: true },
    },
    states: {
        starting: {
            entry: 'reset',
            always: 'ready',
        },

        ready: {
            tags: 'ready',
            on: {
                SELECT: { actions: { type: 'select', params: ({ event }) => ({ kind: event.kind }) } },
                CANCEL: { actions: 'cancel' },
                BUILD: { actions: { type: 'build', params: ({ event }) => ({ pad: event.pad }) } },
                START_WAVE: { guard: 'mayStart', target: 'wave', actions: 'startWave' },
                PAUSE: { target: 'paused', actions: 'pauseReady' },
            },
        },

        wave: {
            tags: 'wave',
            always: [{ guard: 'lost', target: 'lost' }, { guard: 'won', target: 'won' }, { guard: 'waveDone', target: 'ready' }],
            on: {
                TICK: { actions: 'tick' },
                SELECT: { actions: { type: 'select', params: ({ event }) => ({ kind: event.kind }) } },
                CANCEL: { actions: 'cancel' },
                BUILD: { actions: { type: 'build', params: ({ event }) => ({ pad: event.pad }) } },
                PAUSE: { target: 'paused', actions: 'pauseWave' },
            },
        },

        // Nothing moves while paused: TICK is not handled, so positions, cooldowns and supplies stay as they were.
        paused: {
            tags: 'paused',
            on: {
                RESUME: [{ guard: 'resumeToWave', target: 'wave', actions: 'resume' }, { target: 'ready', actions: 'resume' }],
            },
        },

        won: { tags: 'won' },
        lost: { tags: 'lost' },
    },
});

/**
 * The shared tower-defense logic (used by „Лавровият проход“ and every game with a map, towers and waves):
 *
 *   starting → ready (SELECT / BUILD / CANCEL; START_WAVE) → wave (TICK = one fixed step; building goes on)
 *                ↑                                             → ready when the wave is cleared
 *                └──────────── PAUSE ⇄ RESUME (paused: no TICK) → won (last wave cleared, base > 0)
 *                                                               → lost (base 0)
 *   RESTART (any state) → starting
 *
 * The rules are pure functions in `rules.ts`; time comes only from `TICK` events, so tests and the real game
 * run the same simulation and a pause stops everything.
 */
export class TowerDefenseLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
