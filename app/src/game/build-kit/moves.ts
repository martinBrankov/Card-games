/**
 * The rules every building game shares, as pure steps: a level has a budget; the design's cost must fit it
 * (and not be zero) before a test; a passed test wins the level with 1–3 stars for what is left of the
 * budget and opens the next one; a failed one goes back to building.
 */

export interface BuildContext {
    level: number;
    /** Each level's budget, лв. */
    budgets: number[];
    /** What the design costs now. */
    cost: number;
    /** Best stars per level (0 = not passed). */
    stars: number[];
    /** Levels opened (1 = only the first). */
    opened: number;
    /** Tests run in this level. */
    tests: number;
}

export type BuildEvent =
    | { type: 'COST'; cost: number }
    | { type: 'TEST' }
    | { type: 'PASSED' }
    | { type: 'FAILED'; reason: string }
    | { type: 'EDIT' }
    | { type: 'NEXT' }
    | { type: 'PLAY'; level: number };

export type BuildEmitted =
    | { type: 'level'; level: number }
    | { type: 'refused'; why: 'budget' | 'empty' }
    | { type: 'testing'; tests: number }
    | { type: 'won'; level: number; stars: number; cost: number; budget: number; last: boolean }
    | { type: 'failed'; level: number; reason: string };

export type BuildPhase = 'building' | 'testing' | 'won' | 'failed';

export interface Step {
    context: BuildContext;
    events: BuildEmitted[];
}

export interface BuildInput {
    budgets: number[];
    level?: number;
    opened?: number;
    stars?: number[];
}

/** Stars for a design that passed: 3 when it used ≤ 70 % of the budget, 2 ≤ 85 %, else 1. */
export function starsFor(cost: number, budget: number): number {
    return cost <= budget * 0.7 ? 3 : cost <= budget * 0.85 ? 2 : 1;
}

export function startLevel(ctx: Omit<BuildContext, 'level' | 'cost' | 'tests'>, level: number): Step {
    const i = Math.max(0, Math.min(ctx.budgets.length - 1, level));
    return { context: { ...ctx, level: i, cost: 0, tests: 0, opened: Math.max(ctx.opened, i + 1) }, events: [{ type: 'level', level: i }] };
}

export function createContext(input: BuildInput): BuildContext {
    const n = input.budgets.length;
    const stars = Array.from({ length: n }, (_, i) => input.stars?.[i] ?? 0);
    return startLevel({ budgets: input.budgets, stars, opened: Math.max(1, Math.min(n, input.opened ?? 1)) }, input.level ?? 0).context;
}

export function setCost(ctx: BuildContext, cost: number): Step {
    return { context: { ...ctx, cost: Math.max(0, Math.round(cost)) }, events: [] };
}

/** Why a test may not start now (null = it may). */
export function refusal(ctx: BuildContext): 'budget' | 'empty' | null {
    if (ctx.cost <= 0) return 'empty';
    if (ctx.cost > ctx.budgets[ctx.level]) return 'budget';
    return null;
}

export function test(ctx: BuildContext): Step {
    const why = refusal(ctx);
    if (why) return { context: ctx, events: [{ type: 'refused', why }] };
    const tests = ctx.tests + 1;
    return { context: { ...ctx, tests }, events: [{ type: 'testing', tests }] };
}

export function passed(ctx: BuildContext): Step {
    const budget = ctx.budgets[ctx.level];
    const got = starsFor(ctx.cost, budget);
    const stars = ctx.stars.map((s, i) => (i === ctx.level ? Math.max(s, got) : s));
    const last = ctx.level + 1 >= ctx.budgets.length;
    const opened = Math.max(ctx.opened, Math.min(ctx.budgets.length, ctx.level + 2));
    return { context: { ...ctx, stars, opened }, events: [{ type: 'won', level: ctx.level, stars: got, cost: ctx.cost, budget, last }] };
}

export function failed(ctx: BuildContext, reason: string): Step {
    return { context: ctx, events: [{ type: 'failed', level: ctx.level, reason }] };
}
