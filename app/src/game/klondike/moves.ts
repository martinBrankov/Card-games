import { RECYCLE_COST, applyMove, bestTarget, canMove, deal, draw, finishMove, goOn, hint as findHint, movePoints, won, type Move, type PileId } from './rules';
import type { KlondikeContext, KlondikeEmitted, KlondikeMode } from './types';

/** A pure step: the new context and what to announce. */
export interface Step {
    context: KlondikeContext;
    events: KlondikeEmitted[];
}

export interface KlondikeInput {
    /** The clock that times a deal (the sims give their own); Date.now by default. */
    clock?: () => number;
    mode?: KlondikeMode;
    seed?: number;
}

/** „Върни“ remembers this many moves back. */
const HISTORY = 400;

export function createContext(input: KlondikeInput = {}): KlondikeContext {
    return fresh(input.mode ?? 'one', input.seed ?? 1, 0, input.clock ?? Date.now);
}

function fresh(mode: KlondikeMode, seed: number, dealNo: number, clock: () => number): KlondikeContext {
    return { mode, seed, deal: dealNo + 1, table: deal(seed), score: 0, moves: 0, history: [], startedAt: clock(), finishedAt: null, clock, stuck: false };
}

export function newGame(ctx: KlondikeContext, mode: KlondikeMode, seed: number): Step {
    return { context: fresh(mode, seed, ctx.deal, ctx.clock), events: [{ type: 'dealt' }] };
}

/** The context before a change goes on the history. */
function remember(ctx: KlondikeContext): KlondikeContext['history'] {
    return [...ctx.history, { table: ctx.table, score: ctx.score, moves: ctx.moves }].slice(-HISTORY);
}

/** Whether the game can go on. */
function judged(ctx: KlondikeContext): KlondikeContext {
    return { ...ctx, stuck: !won(ctx.table) && goOn(ctx.table, ctx.mode === 'three' ? 3 : 1) === 'dead' };
}

/** A finished table gets its time and the announcement. */
function settle(ctx: KlondikeContext, events: KlondikeEmitted[]): Step {
    if (!won(ctx.table) || ctx.finishedAt !== null) return { context: judged(ctx), events };
    const finishedAt = ctx.clock();
    return { context: { ...ctx, finishedAt }, events: [...events, { type: 'won', moves: ctx.moves, score: ctx.score, time: finishedAt - ctx.startedAt }] };
}

export function drawCards(ctx: KlondikeContext): Step {
    if (!ctx.table.stock.length && !ctx.table.waste.length) return { context: ctx, events: [] };
    const { table, recycled } = draw(ctx.table, ctx.mode === 'three' ? 3 : 1);
    const cost = recycled && ctx.mode === 'one' ? RECYCLE_COST : 0;
    return { context: judged({ ...ctx, table, history: remember(ctx), moves: ctx.moves + 1, score: Math.max(0, ctx.score - cost) }), events: [{ type: 'drawn', recycled }] };
}

export function move(ctx: KlondikeContext, m: Move): Step {
    if (!canMove(ctx.table, m)) return { context: ctx, events: [{ type: 'refused', from: m.from, index: m.index }] };
    const { table, flipped } = applyMove(ctx.table, m);
    const next = { ...ctx, table, history: remember(ctx), moves: ctx.moves + 1, score: Math.max(0, ctx.score + movePoints(m, flipped)) };
    return settle(next, [{ type: 'moved', move: m, flipped, toFoundation: m.to[0] === 'f' }]);
}

/** A tapped card goes where it fits best; nowhere = refused. */
export function auto(ctx: KlondikeContext, from: PileId, index: number): Step {
    const to = bestTarget(ctx.table, from, index);
    return to ? move(ctx, { from, index, to }) : { context: ctx, events: [{ type: 'refused', from, index }] };
}

export function undo(ctx: KlondikeContext): Step {
    const last = ctx.history[ctx.history.length - 1];
    if (!last) return { context: ctx, events: [] };
    return { context: judged({ ...ctx, ...last, history: ctx.history.slice(0, -1), finishedAt: null }), events: [{ type: 'undone' }] };
}

export function hint(ctx: KlondikeContext): Step {
    // nothing worth a hint by itself: the first step of the way on
    const way = findHint(ctx.table) ? null : goOn(ctx.table, ctx.mode === 'three' ? 3 : 1);
    return { context: ctx, events: [{ type: 'hint', move: findHint(ctx.table) ?? (way && way !== 'dead' ? way.move : null) }] };
}

export function finish(ctx: KlondikeContext): Step {
    const m = finishMove(ctx.table);
    return m ? move(ctx, m) : { context: ctx, events: [] };
}
