import { canDraw, canRemove, deal, draw, hint as findHint, remove, stuck, won, type Spot } from './rules';
import type { PyramidContext, PyramidEmitted } from './types';

/** A pure step: the new context and what to announce. */
export interface Step {
    context: PyramidContext;
    events: PyramidEmitted[];
}

export interface PyramidInput {
    /** The clock that times a deal (the sims give their own); Date.now by default. */
    clock?: () => number;
    maxPasses?: number;
    seed?: number;
}

const HISTORY = 400;

export function createContext(input: PyramidInput = {}): PyramidContext {
    return fresh(input.maxPasses ?? 2, input.seed ?? 1, 0, input.clock ?? Date.now);
}

function fresh(maxPasses: number, seed: number, dealNo: number, clock: () => number): PyramidContext {
    return { maxPasses, seed, deal: dealNo + 1, table: deal(seed), moves: 0, history: [], startedAt: clock(), finishedAt: null, clock };
}

export function newGame(ctx: PyramidContext, maxPasses: number, seed: number): Step {
    return { context: fresh(maxPasses, seed, ctx.deal, ctx.clock), events: [{ type: 'dealt' }] };
}

function remember(ctx: PyramidContext): PyramidContext['history'] {
    return [...ctx.history, { table: ctx.table, moves: ctx.moves }].slice(-HISTORY);
}

/** After a change: won (with its time) or stuck is announced. */
function settle(ctx: PyramidContext, events: PyramidEmitted[]): Step {
    if (won(ctx.table) && ctx.finishedAt === null) {
        const finishedAt = ctx.clock();
        return { context: { ...ctx, finishedAt }, events: [...events, { type: 'won', moves: ctx.moves, time: finishedAt - ctx.startedAt }] };
    }
    if (stuck(ctx.table, ctx.maxPasses)) return { context: ctx, events: [...events, { type: 'stuck' }] };
    return { context: ctx, events };
}

export function drawCard(ctx: PyramidContext): Step {
    if (!canDraw(ctx.table, ctx.maxPasses)) return { context: ctx, events: [] };
    const { table, recycled } = draw(ctx.table);
    return settle({ ...ctx, table, history: remember(ctx), moves: ctx.moves + 1 }, [{ type: 'drawn', recycled }]);
}

export function removeCards(ctx: PyramidContext, spots: Spot[]): Step {
    if (!canRemove(ctx.table, spots)) return { context: ctx, events: [{ type: 'refused', spots }] };
    return settle({ ...ctx, table: remove(ctx.table, spots), history: remember(ctx), moves: ctx.moves + 1 }, [{ type: 'removed', spots }]);
}

export function undo(ctx: PyramidContext): Step {
    const last = ctx.history[ctx.history.length - 1];
    if (!last) return { context: ctx, events: [] };
    return { context: { ...ctx, ...last, history: ctx.history.slice(0, -1), finishedAt: null }, events: [{ type: 'undone' }] };
}

export function hint(ctx: PyramidContext): Step {
    return { context: ctx, events: [{ type: 'hint', move: findHint(ctx.table, ctx.maxPasses) }] };
}
