import { applyMove, autoUp, bestTarget, canMove, deal, goOn, hint as findHint, won, type Move, type PileId } from './rules';
import type { FreecellContext, FreecellEmitted } from './types';

/** A pure step: the new context and what to announce. */
export interface Step {
    context: FreecellContext;
    events: FreecellEmitted[];
}

export interface FreecellInput {
    /** The clock that times a deal (the sims give their own); Date.now by default. */
    clock?: () => number;
    cells?: number;
    seed?: number;
}

/** „Върни“ remembers this many moves back. */
const HISTORY = 400;

export function createContext(input: FreecellInput = {}): FreecellContext {
    return fresh(input.cells ?? 4, input.seed ?? 1, 0, input.clock ?? Date.now);
}

function fresh(cells: number, seed: number, dealNo: number, clock: () => number): FreecellContext {
    return { cells, seed, deal: dealNo + 1, table: deal(seed, cells), moves: 0, history: [], startedAt: clock(), finishedAt: null, clock, stuck: false };
}

export function newGame(ctx: FreecellContext, cells: number, seed: number): Step {
    return { context: fresh(cells, seed, ctx.deal, ctx.clock), events: [{ type: 'dealt' }] };
}

/** The same deal from the start (a new deal number on screen = no; the clock starts again). */
export function restart(ctx: FreecellContext): Step {
    return newGame(ctx, ctx.cells, ctx.seed);
}

/** Whether the game can go on. */
function judged(ctx: FreecellContext): FreecellContext {
    return { ...ctx, stuck: !won(ctx.table) && goOn(ctx.table) === 'dead' };
}

function settle(ctx: FreecellContext, events: FreecellEmitted[]): Step {
    if (!won(ctx.table) || ctx.finishedAt !== null) return { context: judged(ctx), events };
    const finishedAt = ctx.clock();
    return { context: { ...ctx, finishedAt }, events: [...events, { type: 'won', moves: ctx.moves, time: finishedAt - ctx.startedAt }] };
}

/** A move, then the safe cards go up by themselves (one undo takes back both). */
export function move(ctx: FreecellContext, m: Move): Step {
    if (!canMove(ctx.table, m)) return { context: ctx, events: [{ type: 'refused', from: m.from, index: m.index }] };
    const after = autoUp(applyMove(ctx.table, m));
    const history = [...ctx.history, { table: ctx.table, moves: ctx.moves }].slice(-HISTORY);
    return settle({ ...ctx, table: after.table, history, moves: ctx.moves + 1 }, [{ type: 'moved', move: m, up: after.moves.length, toFoundation: m.to[0] === 'f' }]);
}

export function auto(ctx: FreecellContext, from: PileId, index: number): Step {
    const to = bestTarget(ctx.table, from, index);
    return to ? move(ctx, { from, index, to }) : { context: ctx, events: [{ type: 'refused', from, index }] };
}

export function undo(ctx: FreecellContext): Step {
    const last = ctx.history[ctx.history.length - 1];
    if (!last) return { context: ctx, events: [] };
    return { context: judged({ ...ctx, ...last, history: ctx.history.slice(0, -1), finishedAt: null }), events: [{ type: 'undone' }] };
}

export function hint(ctx: FreecellContext): Step {
    // nothing worth a hint by itself: the first step of the way on
    const way = findHint(ctx.table) ? null : goOn(ctx.table);
    return { context: ctx, events: [{ type: 'hint', move: findHint(ctx.table) ?? (way && way !== 'dead' ? way.move : null) }] };
}
