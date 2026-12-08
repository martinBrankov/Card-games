/**
 * „Камион с товар“ rules as pure steps: a road with its crates; crates fall off (lost); the truck gets to
 * the flag with some left (won: stars for how many, the next road opens) or crashes, sinks or loses them all.
 */

export interface CargoContext {
    level: number;
    /** Crates of each road. */
    crates: number[];
    /** Crates at the start and left now. */
    total: number;
    left: number;
    /** Best stars per road (0 = not delivered). */
    stars: number[];
    opened: number;
}

export type CargoEvent = { type: 'LOST' } | { type: 'DELIVERED' } | { type: 'CRASHED'; reason: string } | { type: 'RETRY' } | { type: 'NEXT' } | { type: 'PLAY'; level: number };

export type CargoEmitted =
    | { type: 'level'; level: number }
    | { type: 'lost'; left: number }
    | { type: 'won'; level: number; left: number; total: number; stars: number; last: boolean }
    | { type: 'failed'; level: number; reason: string };

export type CargoPhase = 'driving' | 'won' | 'failed';

export interface Step {
    context: CargoContext;
    events: CargoEmitted[];
}

export interface CargoInput {
    /** Crates of each road. */
    crates: number[];
    level?: number;
    opened?: number;
    stars?: number[];
}

/** Stars: every crate → 3, at most two lost → 2, else 1. */
export function starsFor(left: number, total: number): number {
    return left >= total ? 3 : left >= total - 2 ? 2 : 1;
}

export function startLevel(ctx: Omit<CargoContext, 'level' | 'total' | 'left'>, level: number): Step {
    const i = Math.max(0, Math.min(ctx.crates.length - 1, level));
    const total = ctx.crates[i];
    return { context: { ...ctx, level: i, total, left: total, opened: Math.max(ctx.opened, i + 1) }, events: [{ type: 'level', level: i }] };
}

export function createContext(input: CargoInput): CargoContext {
    const levels = input.crates.length;
    const stars = Array.from({ length: levels }, (_, i) => input.stars?.[i] ?? 0);
    return startLevel({ crates: input.crates, stars, opened: Math.max(1, Math.min(levels, input.opened ?? 1)) }, input.level ?? 0).context;
}

export function lost(ctx: CargoContext): Step {
    const left = Math.max(0, ctx.left - 1);
    return { context: { ...ctx, left }, events: [{ type: 'lost', left }] };
}

export function delivered(ctx: CargoContext): Step {
    const got = starsFor(ctx.left, ctx.total);
    const stars = ctx.stars.map((s, i) => (i === ctx.level ? Math.max(s, got) : s));
    const levels = ctx.crates.length;
    const opened = Math.max(ctx.opened, Math.min(levels, ctx.level + 2));
    return { context: { ...ctx, stars, opened }, events: [{ type: 'won', level: ctx.level, left: ctx.left, total: ctx.total, stars: got, last: ctx.level + 1 >= levels }] };
}

export function crashed(ctx: CargoContext, reason: string): Step {
    return { context: ctx, events: [{ type: 'failed', level: ctx.level, reason }] };
}
