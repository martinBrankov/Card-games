/** „Изгаси светлините“ as pure steps: a press, a hint (the next press of a fewest-presses way), a restart, a new puzzle. */
import { lit, makePuzzle, press, reach, solve } from './rules';
import type { LightsOutContext, LightsOutEmitted } from './types';

export interface Step {
    context: LightsOutContext;
    events: LightsOutEmitted[];
}

export interface LightsOutInput {
    level?: string;
    random?: () => number;
    /** A fixed puzzle (tests). */
    puzzle?: { size: number; lights: boolean[] };
}

export function createContext(input: LightsOutInput = {}): LightsOutContext {
    const level = input.level ?? 'easy';
    const p = input.puzzle ? { ...input.puzzle, fewest: solve(input.puzzle.lights, input.puzzle.size)?.length ?? 0 } : makePuzzle(level, input.random ?? Math.random);
    return { level, size: p.size, start: [...p.lights], lights: [...p.lights], moves: 0, fewest: p.fewest, hints: 0, won: false };
}

export function newGame(_ctx: LightsOutContext, level: string, random: () => number = Math.random): Step {
    const context = createContext({ level, random });
    return { context, events: [{ type: 'started', level, size: context.size, fewest: context.fewest }] };
}

export function pressCell(ctx: LightsOutContext, cell: number): Step {
    if (ctx.won || cell < 0 || cell >= ctx.lights.length) return { context: ctx, events: [] };
    const lights = press(ctx.lights, ctx.size, cell);
    const moves = ctx.moves + 1;
    const won = lit(lights) === 0;
    const events: LightsOutEmitted[] = [{ type: 'pressed', cell, toggled: reach(ctx.size, cell), lit: lit(lights) }];
    if (won) events.push({ type: 'won', moves, fewest: ctx.fewest, hints: ctx.hints });
    return { context: { ...ctx, lights, moves, won }, events };
}

/** The next press of a fewest-presses way from here (the game shows it; pressing is up to the player). */
export function hint(ctx: LightsOutContext): Step {
    if (ctx.won) return { context: ctx, events: [] };
    const way = solve(ctx.lights, ctx.size);
    if (!way?.length) return { context: ctx, events: [] };
    return { context: { ...ctx, hints: ctx.hints + 1 }, events: [{ type: 'hinted', cell: way[0] }] };
}

export function reset(ctx: LightsOutContext): Step {
    if (ctx.won) return { context: ctx, events: [] };
    return { context: { ...ctx, lights: [...ctx.start], moves: 0 }, events: [] };
}
