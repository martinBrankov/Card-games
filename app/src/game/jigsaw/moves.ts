/**
 * „Пъзел с парчета“ as pure steps: a piece dropped on its own slot is placed (elsewhere it stays loose), a hint
 * places a loose piece, the loose pieces can be shuffled again, the faint picture in the frame turns on / off.
 */
import { LEVELS, makeEdges, PICTURES } from './rules';
import type { JigsawContext, JigsawEmitted } from './types';

export interface Step {
    context: JigsawContext;
    events: JigsawEmitted[];
}

export interface JigsawInput {
    level?: string;
    picture?: number;
    random?: () => number;
    now?: number;
}

const same = (context: JigsawContext): Step => ({ context, events: [] });

const seedOf = (random: () => number) => Math.floor(random() * 2 ** 31);

export function createContext(input: JigsawInput = {}): JigsawContext {
    const level = input.level ?? 'easy';
    const random = input.random ?? Math.random;
    const { cols, rows } = LEVELS[level] ?? LEVELS.easy;
    const picture = (((input.picture ?? 0) % PICTURES) + PICTURES) % PICTURES;
    return { level, cols, rows, picture, edges: makeEdges(cols, rows, random), placed: Array.from({ length: cols * rows }, () => false), seed: seedOf(random), ghost: false, hints: 0, startedAt: input.now ?? Date.now(), finishedAt: null, won: false };
}

export function newGame(ctx: JigsawContext, level: string, picture?: number, random: () => number = Math.random, now = Date.now()): Step {
    const context = createContext({ level, picture: picture ?? ctx.picture + 1, random, now });
    return { context: { ...context, ghost: ctx.ghost }, events: [{ type: 'started', level, picture: context.picture }] };
}

function place(ctx: JigsawContext, piece: number, hinted: boolean, now: number): Step {
    const placed = ctx.placed.map((p, i) => p || i === piece);
    const won = placed.every(Boolean);
    const context = { ...ctx, placed, hints: ctx.hints + (hinted ? 1 : 0), won, finishedAt: won ? now : null };
    const events: JigsawEmitted[] = [{ type: 'placed', piece, hinted }];
    if (won) events.push({ type: 'won', time: now - ctx.startedAt, hints: context.hints });
    return { context, events };
}

/** A piece let go near `slot` (−1 = near none): on its own slot it is placed. */
export function drop(ctx: JigsawContext, piece: number, slot: number, now = Date.now()): Step {
    if (ctx.won || ctx.placed[piece] !== false) return same(ctx);
    if (slot === piece) return place(ctx, piece, false, now);
    return { context: ctx, events: [{ type: 'missed', piece }] };
}

/** Places a loose piece (one that borders a placed piece or the frame's corner first – like a person would). */
export function hint(ctx: JigsawContext, random: () => number = Math.random, now = Date.now()): Step {
    if (ctx.won) return same(ctx);
    const loose = ctx.placed.flatMap((p, i) => (p ? [] : [i]));
    if (!loose.length) return same(ctx);
    const touches = (i: number) => {
        const c = i % ctx.cols;
        const r = Math.floor(i / ctx.cols);
        return (c > 0 && ctx.placed[i - 1]) || (c < ctx.cols - 1 && ctx.placed[i + 1]) || (r > 0 && ctx.placed[i - ctx.cols]) || (r < ctx.rows - 1 && ctx.placed[i + ctx.cols]);
    };
    const near = loose.filter(touches);
    const pool = near.length ? near : loose.includes(0) ? [0] : loose;
    return place(ctx, pool[Math.floor(random() * pool.length)], true, now);
}

export function scatter(ctx: JigsawContext, random: () => number = Math.random): Step {
    if (ctx.won) return same(ctx);
    return same({ ...ctx, seed: seedOf(random) });
}

export function toggleGhost(ctx: JigsawContext): Step {
    return same({ ...ctx, ghost: !ctx.ghost });
}
