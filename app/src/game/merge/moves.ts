/** „Сливане“ rules as pure steps: the treasures to drop, merges and points, the end. */
import { LEVELS, mergePoints, nextRandom, spawnLevel } from './rules';
import type { MergeContext, MergeEmitted } from './types';

export interface Step {
    context: MergeContext;
    events: MergeEmitted[];
}

export interface MergeInput {
    best?: number;
    seed?: number;
}

/** Two treasures from the seed: the one in the claw and the next. */
function deal(seed: number): { current: number; next: number; seed: number } {
    const a = nextRandom(seed);
    const b = nextRandom(a.seed);
    return { current: spawnLevel(a.value), next: spawnLevel(b.value), seed: b.seed };
}

export function createContext(input: MergeInput = {}): MergeContext {
    const seed = Math.max(1, Math.floor(input.seed ?? Date.now() % 2147483646) + 1);
    return { score: 0, best: Math.max(0, input.best ?? 0), ...deal(seed), dropped: 0, merges: 0, top: 0 };
}

/** The treasure in the claw falls; the next comes into the claw, a new one is next. */
export function drop(ctx: MergeContext): Step {
    const r = nextRandom(ctx.seed);
    const context = { ...ctx, current: ctx.next, next: spawnLevel(r.value), seed: r.seed, dropped: ctx.dropped + 1, top: Math.max(ctx.top, ctx.current) };
    return { context, events: [{ type: 'dropped', level: ctx.current, current: context.current, next: context.next }] };
}

/** Two of `level` merged. */
export function merged(ctx: MergeContext, level: number): Step {
    const points = mergePoints(level);
    const score = ctx.score + points;
    const best = Math.max(ctx.best, score);
    const context = { ...ctx, score, best, merges: ctx.merges + 1, top: Math.max(ctx.top, Math.min(LEVELS, level + 1)) };
    return { context, events: [{ type: 'merged', level, points, score, record: score > ctx.best && ctx.best > 0 }] };
}

export function over(ctx: MergeContext): Step {
    return { context: ctx, events: [{ type: 'over', score: ctx.score, best: ctx.best, record: ctx.score >= ctx.best && ctx.score > 0 }] };
}

export function newGame(ctx: MergeContext, seed?: number): Step {
    const context = createContext({ best: ctx.best, seed });
    return { context, events: [{ type: 'started', current: context.current, next: context.next }] };
}
