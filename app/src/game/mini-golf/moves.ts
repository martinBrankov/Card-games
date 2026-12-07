/** „Мини голф“ rules as pure steps: strokes, water penalties, the end of a hole and of the round. */
import { HOLES, MAX_STROKES, TOTAL_PAR } from './holes';
import type { MiniGolfContext, MiniGolfEmitted } from './types';

export interface Step {
    context: MiniGolfContext;
    events: MiniGolfEmitted[];
}

export interface MiniGolfInput {
    best?: number | null;
}

export function createContext(input: MiniGolfInput = {}): MiniGolfContext {
    return { hole: 0, cards: [], strokes: 0, best: input.best ?? null };
}

export function shot(ctx: MiniGolfContext): Step {
    const strokes = ctx.strokes + 1;
    return { context: { ...ctx, strokes }, events: [{ type: 'shot', strokes }] };
}

/** The ball fell in the water: one stroke more (the ball goes back where it was hit from). */
export function water(ctx: MiniGolfContext): Step {
    const strokes = ctx.strokes + 1;
    return { context: { ...ctx, strokes }, events: [{ type: 'water', strokes }] };
}

/** Whether the hole ends without the ball in the cup (too many strokes). */
export function maxedOut(ctx: MiniGolfContext): boolean {
    return ctx.strokes >= MAX_STROKES;
}

/** The hole is over: in the cup, or out of strokes (then it counts as MAX_STROKES). */
export function holeDone(ctx: MiniGolfContext, sunk: boolean): Step {
    const strokes = Math.min(MAX_STROKES, ctx.strokes);
    const context = { ...ctx, cards: [...ctx.cards, strokes], strokes };
    return { context, events: [{ type: 'holeDone', hole: ctx.hole, strokes, par: HOLES[ctx.hole].par, sunk }] };
}

/** The next hole, or the end of the round. */
export function next(ctx: MiniGolfContext): Step {
    if (ctx.hole + 1 < HOLES.length) {
        const context = { ...ctx, hole: ctx.hole + 1, strokes: 0 };
        return { context, events: [{ type: 'hole', hole: context.hole }] };
    }
    const total = ctx.cards.reduce((s, c) => s + c, 0);
    const record = ctx.best === null || total < ctx.best;
    const best = record ? total : (ctx.best as number);
    return { context: { ...ctx, best }, events: [{ type: 'over', total, par: TOTAL_PAR, best, record }] };
}

export function isLastHole(ctx: MiniGolfContext): boolean {
    return ctx.hole + 1 >= HOLES.length;
}
