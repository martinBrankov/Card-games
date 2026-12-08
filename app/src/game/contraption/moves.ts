/** „Верижна машина“ rules as pure steps: parts used, a run, the basket (stars for using few parts), a miss. */

export interface MachineContext {
    level: number;
    /** The fewest parts of each puzzle. */
    pars: number[];
    /** Parts placed now. */
    used: number;
    stars: number[];
    opened: number;
}

export type MachineEvent = { type: 'PARTS'; used: number } | { type: 'START' } | { type: 'BASKET' } | { type: 'MISSED'; reason: string } | { type: 'RESET' } | { type: 'NEXT' } | { type: 'PLAY'; level: number };

export type MachineEmitted =
    | { type: 'level'; level: number }
    | { type: 'started' }
    | { type: 'won'; level: number; stars: number; used: number; last: boolean }
    | { type: 'failed'; level: number; reason: string }
    | { type: 'reset' };

export type MachinePhase = 'building' | 'running' | 'won' | 'failed';

export interface Step {
    context: MachineContext;
    events: MachineEmitted[];
}

export interface MachineInput {
    pars: number[];
    level?: number;
    opened?: number;
    stars?: number[];
}

/** Stars: as few parts as can be → 3, one more → 2, else 1. */
export function starsFor(used: number, par: number): number {
    return used <= par ? 3 : used === par + 1 ? 2 : 1;
}

export function startLevel(ctx: Omit<MachineContext, 'level' | 'used'>, level: number): Step {
    const i = Math.max(0, Math.min(ctx.pars.length - 1, level));
    return { context: { ...ctx, level: i, used: 0, opened: Math.max(ctx.opened, i + 1) }, events: [{ type: 'level', level: i }] };
}

export function createContext(input: MachineInput): MachineContext {
    const n = input.pars.length;
    const stars = Array.from({ length: n }, (_, i) => input.stars?.[i] ?? 0);
    return startLevel({ pars: input.pars, stars, opened: Math.max(1, Math.min(n, input.opened ?? 1)) }, input.level ?? 0).context;
}

export function basket(ctx: MachineContext): Step {
    const got = starsFor(ctx.used, ctx.pars[ctx.level]);
    const stars = ctx.stars.map((s, i) => (i === ctx.level ? Math.max(s, got) : s));
    const opened = Math.max(ctx.opened, Math.min(ctx.pars.length, ctx.level + 2));
    return { context: { ...ctx, stars, opened }, events: [{ type: 'won', level: ctx.level, stars: got, used: ctx.used, last: ctx.level + 1 >= ctx.pars.length }] };
}
