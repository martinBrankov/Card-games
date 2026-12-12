/**
 * „Мостове между острови“ as pure steps: tapping an island picks it and tapping a neighbour builds (0 → 1 → 2 → 0
 * bridges), tapping the water between two islands or sliding from an island does the same; a bridge across
 * another is refused. Undo, restart, a hint (one edge set as in the solution, wrong ones first).
 */
import { makePuzzle, solved } from './rules';
import type { Dir, IslandsContext, IslandsEmitted } from './types';

export interface Step {
    context: IslandsContext;
    events: IslandsEmitted[];
}

export interface IslandsInput {
    level?: string;
    random?: () => number;
    now?: number;
}

const same = (context: IslandsContext): Step => ({ context, events: [] });

export function createContext(input: IslandsInput = {}): IslandsContext {
    const level = input.level ?? 'easy';
    const p = makePuzzle(level, input.random ?? Math.random);
    return { level, size: p.size, islands: p.islands, edges: p.edges, crossings: p.crossings, solution: p.solution, bridges: p.edges.map(() => 0), selected: -1, history: [], moves: 0, hints: 0, startedAt: input.now ?? Date.now(), finishedAt: null, won: false };
}

export function newGame(_ctx: IslandsContext, level: string, random: () => number = Math.random, now = Date.now()): Step {
    return { context: createContext({ level, random, now }), events: [{ type: 'started', level }] };
}

/** Sets an edge's bridges (history, the win). */
function build(ctx: IslandsContext, edge: number, count: number, now: number, hinted = false): Step {
    const bridges = ctx.bridges.map((b, i) => (i === edge ? count : b));
    const won = solved(ctx, bridges);
    const context = { ...ctx, bridges, selected: -1, history: [...ctx.history, ctx.bridges], moves: ctx.moves + 1, hints: ctx.hints + (hinted ? 1 : 0), won, finishedAt: won ? now : null };
    const events: IslandsEmitted[] = [{ type: 'built', edge, bridges: count }];
    if (won) events.push({ type: 'won', time: now - ctx.startedAt, moves: context.moves, hints: context.hints });
    return { context, events };
}

/** The next count on an edge (0 → 1 → 2 → 0); a first bridge across a built one is refused. */
function cycle(ctx: IslandsContext, edge: number, now: number): Step {
    const next = (ctx.bridges[edge] + 1) % 3;
    if (next === 1 && ctx.crossings[edge].some((j) => ctx.bridges[j] > 0)) return { context: { ...ctx, selected: -1 }, events: [{ type: 'blocked', edge }] };
    return build(ctx, edge, next, now);
}

const edgeBetween = (ctx: IslandsContext, a: number, b: number) => ctx.edges.findIndex((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));

/** A tap on an island (pick / build to the picked one) or on the water between two islands (build there). */
export function tap(ctx: IslandsContext, cell: number, now = Date.now()): Step {
    if (ctx.won) return same(ctx);
    const island = ctx.islands.findIndex((i) => i.cell === cell);
    if (island >= 0) {
        if (ctx.selected === island) return same({ ...ctx, selected: -1 });
        if (ctx.selected >= 0) {
            const edge = edgeBetween(ctx, ctx.selected, island);
            if (edge >= 0) return cycle(ctx, edge, now);
        }
        return same({ ...ctx, selected: island });
    }
    const over = ctx.edges.map((e, i) => (e.cells.includes(cell) ? i : -1)).filter((i) => i >= 0);
    if (!over.length) return same({ ...ctx, selected: -1 });
    // where two ways cross the same water, the one that has bridges (or is free to build) goes first
    const edge = over.find((i) => ctx.bridges[i] > 0) ?? over.find((i) => !ctx.crossings[i].some((j) => ctx.bridges[j] > 0)) ?? over[0];
    return cycle(ctx, edge, now);
}

/** A slide from an island: build towards the nearest island that way. */
export function swipe(ctx: IslandsContext, cell: number, dir: Dir, now = Date.now()): Step {
    if (ctx.won) return same(ctx);
    const island = ctx.islands.findIndex((i) => i.cell === cell);
    if (island < 0) return same(ctx);
    const r = Math.floor(cell / ctx.size);
    const c = cell % ctx.size;
    const edge = ctx.edges.findIndex((e) => {
        if (e.a !== island && e.b !== island) return false;
        const other = ctx.islands[e.a === island ? e.b : e.a].cell;
        const or = Math.floor(other / ctx.size);
        const oc = other % ctx.size;
        return (dir === 'right' && or === r && oc > c) || (dir === 'left' && or === r && oc < c) || (dir === 'down' && oc === c && or > r) || (dir === 'up' && oc === c && or < r);
    });
    return edge < 0 ? same({ ...ctx, selected: -1 }) : cycle(ctx, edge, now);
}

export function undo(ctx: IslandsContext): Step {
    if (ctx.won || !ctx.history.length) return same(ctx);
    return same({ ...ctx, bridges: ctx.history[ctx.history.length - 1], history: ctx.history.slice(0, -1), selected: -1 });
}

export function reset(ctx: IslandsContext): Step {
    if (ctx.won || ctx.bridges.every((b) => !b)) return same(ctx);
    return same({ ...ctx, bridges: ctx.edges.map(() => 0), history: [...ctx.history, ctx.bridges], selected: -1 });
}

/** Sets one edge as in the solution: a wrong one first (too many, or blocking), else a missing one. */
export function hint(ctx: IslandsContext, now = Date.now()): Step {
    if (ctx.won) return same(ctx);
    const wrong = ctx.bridges.findIndex((b, i) => b > ctx.solution[i]);
    const edge = wrong >= 0 ? wrong : ctx.bridges.findIndex((b, i) => b !== ctx.solution[i]);
    if (edge < 0) return same(ctx);
    return build(ctx, edge, ctx.solution[edge], now, true);
}
