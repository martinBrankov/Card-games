import { SHAPE, adjacent, afterSwap, findMove, freshBoard, levelGoal, makesLine, reshuffle, resolve, type Board } from './rules';
import type { JewelsContext, JewelsEmitted } from './types';

export interface Step {
    context: JewelsContext;
    events: JewelsEmitted[];
}

export interface JewelsInput {
    level?: number;
    random?: () => number;
    /** A fixed board (tests). */
    board?: Board;
}

export function createContext(input: JewelsInput = {}, random: () => number = input.random ?? Math.random): JewelsContext {
    const level = Math.max(1, input.level ?? 1);
    const { target, moves } = levelGoal(level);
    const fresh = input.board ? { board: [...input.board], nextId: Math.max(0, ...input.board.map((g) => g?.id ?? 0)) + 1 } : freshBoard(random);
    return { level, target, movesLeft: moves, score: 0, board: fresh.board, nextId: fresh.nextId, best: level };
}

/** A level from the start (keeps the best level reached). */
export function startLevel(ctx: JewelsContext, level: number, random: () => number = Math.random): Step {
    const context = { ...createContext({ level }, random), best: Math.max(ctx.best, level) };
    return { context, events: [{ type: 'started', board: context.board, level, target: context.target, moves: context.movesLeft }] };
}

export const won = (ctx: JewelsContext) => ctx.score >= ctx.target;
export const lost = (ctx: JewelsContext) => !won(ctx) && ctx.movesLeft <= 0;

/**
 * Swaps two neighbours. Without a line the gems go back (`rejected`, no move used); with one the board
 * is resolved (cascades included), a move is used and the points are added. A board left without a
 * move is reshuffled.
 */
export function swap(ctx: JewelsContext, a: number, b: number, random: () => number = Math.random): Step {
    if (won(ctx) || lost(ctx) || !adjacent(a, b, SHAPE.cols) || !ctx.board[a] || !ctx.board[b]) return { context: ctx, events: [] };
    if (!makesLine(ctx.board, a, b)) return { context: ctx, events: [{ type: 'rejected', a, b }] };
    const done = resolve(afterSwap(ctx.board, a, b), random, ctx.nextId);
    let context: JewelsContext = { ...ctx, board: done.board, nextId: done.nextId, score: ctx.score + done.gained, movesLeft: ctx.movesLeft - 1 };
    const events: JewelsEmitted[] = [{ type: 'swapped', a, b, stages: done.stages, gained: done.gained, chains: done.chains, score: context.score }];
    if (won(context)) events.push({ type: 'won', level: context.level, score: context.score });
    else if (lost(context)) events.push({ type: 'lost', level: context.level, score: context.score });
    else if (!findMove(context.board)) {
        const mixed = reshuffle(context.board, random, context.nextId);
        context = { ...context, board: mixed.board, nextId: mixed.nextId };
        events.push({ type: 'shuffled', board: mixed.board });
    }
    return { context, events };
}
