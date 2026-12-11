/** „Бутни сандъците“ as pure steps: a move or a push, a walk to a square, undo, a restart, a hint, the next room. */
import { roomCount, roomOf, solve, solvedBy, step, tryMove, walkTo, type Dir } from './rules';
import type { CratesContext, CratesEmitted } from './types';

export interface Step {
    context: CratesContext;
    events: CratesEmitted[];
}

export interface CratesInput {
    level?: string;
    index?: number;
}

export function createContext(input: CratesInput = {}): CratesContext {
    const level = input.level ?? 'easy';
    const index = Math.max(0, Math.min((input.index ?? 0), roomCount(level) - 1));
    const room = roomOf(level, index);
    return { level, index, room, crates: [...room.crates], player: room.player, moves: 0, pushes: 0, history: [], hints: 0, won: false };
}

const started = (ctx: CratesContext): CratesEmitted => ({ type: 'started', level: ctx.level, index: ctx.index, count: roomCount(ctx.level) });

export function newGame(level: string, index = 0): Step {
    const context = createContext({ level, index });
    return { context, events: [started(context)] };
}

/** The next room of the level (after the last, the first again). */
export function nextRoom(ctx: CratesContext): Step {
    const context = createContext({ level: ctx.level, index: (ctx.index + 1) % roomCount(ctx.level) });
    return { context, events: [started(context)] };
}

const remember = (ctx: CratesContext) => [...ctx.history, { crates: ctx.crates, player: ctx.player, moves: ctx.moves, pushes: ctx.pushes }];

function finish(ctx: CratesContext, events: CratesEmitted[]): Step {
    if (!solvedBy(ctx.room, ctx.crates)) return { context: ctx, events };
    const start = roomOf(ctx.level, ctx.index);
    const fewest = solve(start, start.crates, start.player)?.length ?? ctx.moves;
    return { context: { ...ctx, won: true }, events: [...events, { type: 'won', level: ctx.level, index: ctx.index, moves: ctx.moves, pushes: ctx.pushes, fewest }] };
}

export function move(ctx: CratesContext, dir: Dir): Step {
    if (ctx.won) return { context: ctx, events: [] };
    const m = tryMove(ctx.room, ctx.crates, ctx.player, dir);
    if (!m) return { context: ctx, events: [{ type: 'bumped', dir }] };
    const context = { ...ctx, history: remember(ctx), crates: m.crates, player: m.player, moves: ctx.moves + 1, pushes: ctx.pushes + (m.pushed !== null ? 1 : 0) };
    return finish(context, [{ type: 'moved', dir, path: [ctx.player, m.player], pushed: m.pushed }]);
}

/** Walks (without pushing) to a square, the shortest way – one step for „Върни“. */
export function walk(ctx: CratesContext, to: number): Step {
    if (ctx.won) return { context: ctx, events: [] };
    const path = walkTo(ctx.room, ctx.crates, ctx.player, to);
    if (!path?.length) return { context: ctx, events: [] };
    const cells = [ctx.player];
    for (const d of path) cells.push(cells[cells.length - 1] + step(ctx.room.width, d));
    const context = { ...ctx, history: remember(ctx), player: to, moves: ctx.moves + path.length };
    return { context, events: [{ type: 'moved', dir: path[path.length - 1], path: cells, pushed: null }] };
}

export function undo(ctx: CratesContext): Step {
    const last = ctx.history[ctx.history.length - 1];
    if (!last || ctx.won) return { context: ctx, events: [] };
    return { context: { ...ctx, ...last, history: ctx.history.slice(0, -1) }, events: [] };
}

export function reset(ctx: CratesContext): Step {
    if (ctx.won) return { context: ctx, events: [] };
    const fresh = createContext({ level: ctx.level, index: ctx.index });
    return { context: { ...fresh, hints: ctx.hints }, events: [] };
}

/** The next move of a fewest-moves way from here (or „stuck“ when no way is left). */
export function hint(ctx: CratesContext): Step {
    if (ctx.won) return { context: ctx, events: [] };
    const way = solve(ctx.room, ctx.crates, ctx.player);
    if (!way) return { context: ctx, events: [{ type: 'stuck' }] };
    return { context: { ...ctx, hints: ctx.hints + 1 }, events: [{ type: 'hinted', dir: way[0] }] };
}
