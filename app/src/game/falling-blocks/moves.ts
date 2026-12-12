/**
 * „Падащи блокчета“ as pure steps: left / right / turn / a step down (soft) / a drop to the bottom (hard), and the
 * fall step (TICK) that moves the piece down or locks it; locking clears full rows, scores, speeds up, brings the
 * next piece – or ends the game when it does not fit.
 */
import { COLS, ROWS, ROWS_PER_SPEED, bag, dropDistance, fits, lock, pointsFor, spawn, turned, type Piece } from './rules';
import type { FallingBlocksContext, FallingBlocksEmitted } from './types';

export interface Step {
    context: FallingBlocksContext;
    events: FallingBlocksEmitted[];
}

export interface FallingBlocksInput {
    level?: string;
    seed?: number;
}

const same = (context: FallingBlocksContext): Step => ({ context, events: [] });

/** Makes sure at least two pieces are queued (a new shuffled bag when needed). */
function fill(ctx: FallingBlocksContext): FallingBlocksContext {
    let { queue, seed } = ctx;
    while (queue.length < 2) {
        const b = bag(ctx.level, seed);
        queue = [...queue, ...b.kinds];
        seed = b.seed;
    }
    return { ...ctx, queue, seed };
}

/** Takes the next piece from the queue; the game is over when it does not fit. */
function next(ctx: FallingBlocksContext, events: FallingBlocksEmitted[]): Step {
    const filled = fill(ctx);
    const piece = spawn(filled.queue[0]);
    const context = fill({ ...filled, queue: filled.queue.slice(1), piece });
    if (!fits(context.board, piece)) {
        events.push({ type: 'over', score: context.score, lines: context.lines });
        return { context: { ...context, over: true }, events };
    }
    return { context, events };
}

export function createContext(input: FallingBlocksInput = {}): FallingBlocksContext {
    const level = input.level ?? 'easy';
    const seed = Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646));
    const empty: FallingBlocksContext = { level, board: Array(COLS * ROWS).fill(0), piece: null, queue: [], seed, score: 0, lines: 0, speed: 1, over: false };
    return next(empty, []).context;
}

export function newGame(_ctx: FallingBlocksContext, level: string, seed?: number): Step {
    return { context: createContext({ level, seed }), events: [{ type: 'started', level }] };
}

function shift(ctx: FallingBlocksContext, dx: number): Step {
    if (ctx.over || !ctx.piece) return same(ctx);
    const piece = { ...ctx.piece, x: ctx.piece.x + dx };
    return fits(ctx.board, piece) ? { context: { ...ctx, piece }, events: [{ type: 'moved' }] } : same(ctx);
}

export const left = (ctx: FallingBlocksContext): Step => shift(ctx, -1);
export const right = (ctx: FallingBlocksContext): Step => shift(ctx, 1);

export function turn(ctx: FallingBlocksContext): Step {
    if (ctx.over || !ctx.piece) return same(ctx);
    const piece = turned(ctx.board, ctx.piece);
    return piece ? { context: { ...ctx, piece }, events: [{ type: 'turned' }] } : same(ctx);
}

/** Locks the piece, clears rows, scores, speeds up, brings the next one. */
function settle(ctx: FallingBlocksContext, piece: Piece, dropped: number): Step {
    const done = lock(ctx.board, piece);
    const events: FallingBlocksEmitted[] = [{ type: 'locked', dropped }];
    const lines = ctx.lines + done.rows.length;
    const speed = 1 + Math.floor(lines / ROWS_PER_SPEED);
    const points = pointsFor(done.rows.length, ctx.speed);
    let context: FallingBlocksContext = { ...ctx, board: done.board, piece: null, lines, speed, score: ctx.score + points + dropped };
    if (done.rows.length) events.push({ type: 'cleared', rows: done.rows, points });
    if (speed > ctx.speed) events.push({ type: 'faster', speed });
    if (done.above) {
        events.push({ type: 'over', score: context.score, lines });
        context = { ...context, over: true };
        return { context, events };
    }
    return next(context, events);
}

/** The fall step: one row down, or lock when it cannot. */
export function tick(ctx: FallingBlocksContext): Step {
    if (ctx.over || !ctx.piece) return same(ctx);
    const piece = { ...ctx.piece, y: ctx.piece.y + 1 };
    if (fits(ctx.board, piece)) return same({ ...ctx, piece });
    return settle(ctx, ctx.piece, 0);
}

/** A step down by the player (1 point), locking when it cannot go further. */
export function down(ctx: FallingBlocksContext): Step {
    if (ctx.over || !ctx.piece) return same(ctx);
    const piece = { ...ctx.piece, y: ctx.piece.y + 1 };
    if (fits(ctx.board, piece)) return { context: { ...ctx, piece, score: ctx.score + 1 }, events: [{ type: 'moved' }] };
    return settle(ctx, ctx.piece, 0);
}

/** Straight to the bottom (2 points a row) and lock. */
export function drop(ctx: FallingBlocksContext): Step {
    if (ctx.over || !ctx.piece) return same(ctx);
    const d = dropDistance(ctx.board, ctx.piece);
    return settle(ctx, { ...ctx.piece, y: ctx.piece.y + d }, d * 2);
}
