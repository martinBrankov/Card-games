/** „Прашка“ rules as pure steps: stones, points for what breaks, a level won or failed, opened levels. */
import { LEVELS } from './levels';
import { POINTS, STONE_BONUS, type Broken } from './rules';
import type { SlingshotContext, SlingshotEmitted } from './types';

export interface Step {
    context: SlingshotContext;
    events: SlingshotEmitted[];
}

export interface SlingshotInput {
    level?: number;
    opened?: number;
}

/** A level from its start. */
export function startLevel(level: number, opened: number): Step {
    const i = Math.max(0, Math.min(LEVELS.length - 1, level));
    const spec = LEVELS[i];
    return { context: { level: i, stones: spec.stones, jarsLeft: spec.jars.length, score: 0, opened: Math.max(opened, i + 1) }, events: [{ type: 'level', level: i }] };
}

export function createContext(input: SlingshotInput = {}): SlingshotContext {
    return startLevel(input.level ?? 0, input.opened ?? 1).context;
}

export function shot(ctx: SlingshotContext): Step {
    const stones = Math.max(0, ctx.stones - 1);
    return { context: { ...ctx, stones }, events: [{ type: 'shot', stones }] };
}

export function broke(ctx: SlingshotContext, what: Broken): Step {
    const points = POINTS[what];
    const score = ctx.score + points;
    const jarsLeft = what === 'jar' ? Math.max(0, ctx.jarsLeft - 1) : ctx.jarsLeft;
    return { context: { ...ctx, score, jarsLeft }, events: [{ type: 'broke', what, points, score, jarsLeft }] };
}

/** Everything stopped after a shot: won (no amphorae left), failed (no stones left), or aim again. */
export function settle(ctx: SlingshotContext): Step {
    if (ctx.jarsLeft === 0) {
        const bonus = ctx.stones * STONE_BONUS;
        const last = ctx.level + 1 >= LEVELS.length;
        const context = { ...ctx, score: ctx.score + bonus, opened: Math.max(ctx.opened, Math.min(LEVELS.length, ctx.level + 2)) };
        return { context, events: [{ type: 'won', level: ctx.level, score: context.score, bonus, last }] };
    }
    if (ctx.stones === 0) return { context: ctx, events: [{ type: 'failed', level: ctx.level }] };
    return { context: ctx, events: [] };
}
