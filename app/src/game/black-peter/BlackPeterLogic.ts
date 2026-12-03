import { enqueueActions, setup } from 'xstate';
import { GameLogic } from '../base/GameLogic';
import { HUMAN } from './rules';
import { botDraw, canDraw, createContext, deal, draw, type Step } from './moves';
import type { BlackPeterContext, BlackPeterEmitted, BlackPeterEvent, BlackPeterInput, BlackPeterPhase } from './types';

/** The bits of XState's `enqueue` that a Step needs. */
interface Enqueue {
    assign(assigner: () => BlackPeterContext): void;
    emit(event: BlackPeterEmitted): void;
}

/** Apply a pure Step: new context + its announcements. */
function commit(enqueue: Enqueue, step: Step): void {
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}

const blackPeterMachine = setup({
    types: {
        input: {} as BlackPeterInput,
        context: {} as BlackPeterContext,
        events: {} as BlackPeterEvent,
        emitted: {} as BlackPeterEmitted,
        tags: {} as BlackPeterPhase,
    },
    delays: {
        bot: ({ context }) => context.botDelay,
        settle: ({ context }) => context.settleDelay,
    },
    guards: {
        gameOver: ({ context }) => context.loser !== null,
        humanTurn: ({ context }) => context.turn === HUMAN,
        validPick: ({ context, event }) => event.type === 'PICK' && context.turn === HUMAN && canDraw(context, event.index),
    },
    actions: {
        deal: enqueueActions(({ context, enqueue }) => commit(enqueue, deal(context))),
        humanDraws: enqueueActions(({ context, event, enqueue }) => {
            if (event.type === 'PICK') commit(enqueue, draw(context, event.index));
        }),
        botDraws: enqueueActions(({ context, enqueue }) => commit(enqueue, botDraw(context))),
    },
}).createMachine({
    id: 'blackPeter',
    context: ({ input }) => createContext(input),
    initial: 'dealing',
    // a new game from anywhere: leaving a state cancels its pending delay, so no late bot move survives
    on: { NEW_GAME: { target: '.dealing' } },
    states: {
        dealing: {
            entry: 'deal',
            always: 'deciding',
        },
        /** Whose turn is it – or is the game over? */
        deciding: {
            always: [{ guard: 'gameOver', target: 'over' }, { guard: 'humanTurn', target: 'human' }, { target: 'bot' }],
        },
        human: {
            tags: ['humanTurn'],
            on: { PICK: { guard: 'validPick', actions: 'humanDraws', target: 'settling' } },
        },
        bot: {
            tags: ['botTurn'],
            after: { bot: { actions: 'botDraws', target: 'settling' } },
        },
        /** The draw is shown; the next turn waits for it. Picks arriving now are ignored. */
        settling: {
            tags: ['settling'],
            after: { settle: 'deciding' },
        },
        over: { tags: ['gameOver'] },
    },
});

/** The behaviour of Black Peter: deal, then draw in turn until one player is left with Black Peter. */
export class BlackPeterLogic extends GameLogic<typeof blackPeterMachine> {
    protected readonly machine = blackPeterMachine;
}

export type { BlackPeterContext, BlackPeterEmitted, BlackPeterEvent, BlackPeterInput, BlackPeterPhase } from './types';
