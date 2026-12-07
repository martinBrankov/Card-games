/** „Пинбол“ rules as pure steps: points for hits, the lit targets, balls, the end. */
import { BALLS, POINTS, TARGETS_BONUS, type PinHit } from './rules';
import type { PinballContext, PinballEmitted } from './types';

export interface Step {
    context: PinballContext;
    events: PinballEmitted[];
}

export interface PinballInput {
    best?: number;
}

export function createContext(input: PinballInput = {}): PinballContext {
    return { score: 0, best: Math.max(0, input.best ?? 0), ball: 1, lit: [false, false, false] };
}

export function hit(ctx: PinballContext, what: PinHit, index: number): Step {
    let points = POINTS[what];
    let lit = ctx.lit;
    let bonus = false;
    if (what === 'target') {
        lit = lit.map((on, i) => on || i === index);
        if (lit.every(Boolean)) {
            points += TARGETS_BONUS;
            lit = lit.map(() => false);
            bonus = true;
        }
    }
    const score = ctx.score + points;
    return { context: { ...ctx, score, lit }, events: [{ type: 'scored', hit: what, points, score, lit, bonus }] };
}

export function drain(ctx: PinballContext): Step {
    const last = ctx.ball >= BALLS;
    const events: PinballEmitted[] = [{ type: 'drained', ball: ctx.ball, last }];
    if (last) {
        const record = ctx.score > ctx.best;
        const best = Math.max(ctx.best, ctx.score);
        events.push({ type: 'over', score: ctx.score, best, record });
        return { context: { ...ctx, best }, events };
    }
    const context = { ...ctx, ball: ctx.ball + 1 };
    events.push({ type: 'ready', ball: context.ball });
    return { context, events };
}

export const lastBall = (ctx: PinballContext): boolean => ctx.ball >= BALLS;
