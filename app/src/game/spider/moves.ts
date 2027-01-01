import { RUN_POINTS, START_POINTS, applyMove, bestTarget, canDeal, canMove, deal, dealRow, goOn, hint as findHint, won, type Move, type SuitCount } from './rules';
import type { SpiderContext, SpiderEmitted } from './types';

/** A pure step: the new context and what to announce. */
export interface Step {
    context: SpiderContext;
    events: SpiderEmitted[];
}

export interface SpiderInput {
    /** The clock that times a deal (the sims give their own); Date.now by default. */
    clock?: () => number;
    suits?: SuitCount;
    seed?: number;
}

/** „Върни“ remembers this many moves back. */
const HISTORY = 400;

export function createContext(input: SpiderInput = {}): SpiderContext {
    return fresh(input.suits ?? 1, input.seed ?? 1, 0, input.clock ?? Date.now);
}

function fresh(suits: SuitCount, seed: number, dealNo: number, clock: () => number): SpiderContext {
    return { suits, seed, deal: dealNo + 1, table: deal(seed, suits), score: START_POINTS, moves: 0, history: [], startedAt: clock(), finishedAt: null, clock, stuck: false };
}

export function newGame(ctx: SpiderContext, suits: SuitCount, seed: number): Step {
    return { context: fresh(suits, seed, ctx.deal, ctx.clock), events: [{ type: 'dealt' }] };
}

function remember(ctx: SpiderContext): SpiderContext['history'] {
    return [...ctx.history, { table: ctx.table, score: ctx.score, moves: ctx.moves }].slice(-HISTORY);
}

/** Whether the game can go on. */
function judged(ctx: SpiderContext): SpiderContext {
    return { ...ctx, stuck: !won(ctx.table) && goOn(ctx.table) === 'dead' };
}

/** A finished table gets its time and the announcement. */
function settle(ctx: SpiderContext, events: SpiderEmitted[]): Step {
    if (!won(ctx.table) || ctx.finishedAt !== null) return { context: judged(ctx), events };
    const finishedAt = ctx.clock();
    return { context: { ...ctx, finishedAt }, events: [...events, { type: 'won', moves: ctx.moves, score: ctx.score, time: finishedAt - ctx.startedAt }] };
}

export function dealCards(ctx: SpiderContext): Step {
    if (!canDeal(ctx.table)) return { context: ctx, events: [{ type: 'noDeal', empty: ctx.table.stock.length > 0 }] };
    const { table, runs } = dealRow(ctx.table);
    const next = { ...ctx, table, history: remember(ctx), moves: ctx.moves + 1, score: ctx.score - 1 + runs * RUN_POINTS };
    return settle(next, [{ type: 'rowDealt', runs }]);
}

export function move(ctx: SpiderContext, m: Move): Step {
    if (!canMove(ctx.table, m)) return { context: ctx, events: [{ type: 'refused', from: m.from, index: m.index }] };
    const { table, runs } = applyMove(ctx.table, m);
    const next = { ...ctx, table, history: remember(ctx), moves: ctx.moves + 1, score: ctx.score - 1 + runs * RUN_POINTS };
    return settle(next, [{ type: 'moved', move: m, runs }]);
}

/** A tapped card goes where it fits best; nowhere = refused. */
export function auto(ctx: SpiderContext, from: number, index: number): Step {
    const to = bestTarget(ctx.table, from, index);
    return to === null ? { context: ctx, events: [{ type: 'refused', from, index }] } : move(ctx, { from, index, to });
}

export function undo(ctx: SpiderContext): Step {
    const last = ctx.history[ctx.history.length - 1];
    if (!last) return { context: ctx, events: [] };
    return { context: judged({ ...ctx, ...last, history: ctx.history.slice(0, -1), finishedAt: null }), events: [{ type: 'undone' }] };
}

export function hint(ctx: SpiderContext): Step {
    // nothing worth a hint by itself: the first step of the way on
    const way = findHint(ctx.table) ? null : goOn(ctx.table);
    return { context: ctx, events: [{ type: 'hint', move: findHint(ctx.table) ?? (way && way !== 'dead' ? way.move : null) }] };
}
