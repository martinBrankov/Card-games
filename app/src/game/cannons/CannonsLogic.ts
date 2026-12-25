import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { aim, createContext, fire, landed, move, nextTurn, startBattle, type CannonsInput, type Step } from './moves';
import type { CannonsContext, CannonsEmitted, CannonsEvent, CannonsPhase } from './types';

interface Enqueue {
    assign(assigner: () => CannonsContext): void;
    emit(event: CannonsEmitted): void;
}

function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const machine = setup({
    types: {
        input: {} as CannonsInput,
        context: {} as CannonsContext,
        events: {} as CannonsEvent,
        emitted: {} as CannonsEmitted,
        tags: {} as CannonsPhase,
    },
    guards: {
        over: ({ context }) => context.winner !== null,
    },
    actions: {
        started: enqueueActions(({ context, enqueue }) => {
            enqueue.emit({ type: 'battle', mode: context.mode });
            enqueue.emit({ type: 'turn', turn: context.turn, wind: context.wind });
        }),
        play: enqueueActions(({ event, enqueue }) => event.type === 'PLAY' && commit(enqueue, startBattle(event.mode, event.seed))),
        aim: enqueueActions(({ context, event, enqueue }) => event.type === 'AIM' && commit(enqueue, aim(context, event.shot))),
        move: enqueueActions(({ context, event, enqueue }) => event.type === 'MOVE' && commit(enqueue, move(context, event.dir))),
        fire: enqueueActions(({ context, enqueue }) => commit(enqueue, fire(context))),
        landed: enqueueActions(({ context, event, enqueue }) => event.type === 'LANDED' && commit(enqueue, landed(context, event.impact))),
        next: enqueueActions(({ context, enqueue }) => commit(enqueue, nextTurn(context))),
    },
}).createMachine({
    id: 'cannons',
    context: ({ input }) => createContext(input),
    initial: 'aiming',
    entry: 'started',
    on: {
        PLAY: { target: '.aiming', actions: 'play' },
    },
    states: {
        aiming: { tags: 'aiming', on: { AIM: { actions: 'aim' }, MOVE: { actions: 'move' }, FIRE: { target: 'flying', actions: 'fire' } } },
        flying: { tags: 'flying', on: { LANDED: { target: 'settling', actions: 'landed' } } },
        settling: { tags: 'settling', always: { guard: 'over', target: 'over' }, on: { READY: { target: 'aiming', actions: 'next' } } },
        over: { tags: 'over' },
    },
});

/**
 * „Канонада“ as a state machine: aiming (AIM turns the barrel of the player on turn, MOVE drives the cannon a
 * step within the turn's limit, FIRE shoots and the recoil shakes the aim) → flying
 * (the game flies the shell and says LANDED) → settling (crater, damage; the game shows the blast, then
 * READY) → aiming of the other player with a new wind, or over (a cannon is gone). PLAY starts a new battle
 * any time. The ground, the flight and the damage are `battlefield.ts`.
 */
export class CannonsLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
    protected override readonly atOnce = { AIM: 250 };

    /** The barrel stays under the finger while an older aim comes back from the server. */
    protected override keep(own: CannonsContext | null, next: CannonsContext): CannonsContext {
        const same = own?.turn === 0 && next.turn === 0 && own.shots === next.shots && own.ground.top.length === next.ground.top.length;
        return same ? { ...next, aims: [own.aims[0], next.aims[1]] } : next;
    }
}
