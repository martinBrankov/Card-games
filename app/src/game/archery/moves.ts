/**
 * „Стрелба с лък“ as pure steps: an arrow shot at a point with some draw lands (drop, wind, spread – seeded) and
 * scores; three arrows end an end; NEXT clears the face; six ends end the round.
 */
import { ARROWS, ENDS, landing, nextRandom, scoreAt, windFor } from './rules';
import type { ArcheryContext, ArcheryEmitted } from './types';

export interface Step {
    context: ArcheryContext;
    events: ArcheryEmitted[];
}

export interface ArcheryInput {
    level?: string;
    seed?: number;
}

const same = (context: ArcheryContext): Step => ({ context, events: [] });

export function createContext(input: ArcheryInput = {}): ArcheryContext {
    const level = input.level ?? 'easy';
    const w = windFor(level, Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646)));
    return { level, end: 0, arrows: [], ends: [], wind: w.wind, endDone: false, tens: 0, xs: 0, seed: w.seed, over: false };
}

export function newGame(_ctx: ArcheryContext, level: string, seed?: number): Step {
    return { context: createContext({ level, seed }), events: [{ type: 'started', level }] };
}

export function shoot(ctx: ArcheryContext, x: number, y: number, draw: number): Step {
    if (ctx.over || ctx.endDone) return same(ctx);
    const a = nextRandom(ctx.seed);
    const b = nextRandom(a.seed);
    const land = landing(ctx.level, x, y, draw, ctx.wind, a.value, b.value);
    const hit = scoreAt(land.x, land.y);
    const arrows = [...ctx.arrows, hit];
    const w = windFor(ctx.level, b.seed);
    const events: ArcheryEmitted[] = [{ type: 'hit', hit }];
    let context: ArcheryContext = { ...ctx, arrows, wind: w.wind, seed: w.seed, tens: ctx.tens + (hit.score === 10 ? 1 : 0), xs: ctx.xs + (hit.x10 ? 1 : 0) };
    if (arrows.length >= ARROWS) {
        const total = arrows.reduce((s, h) => s + h.score, 0);
        const ends = [...ctx.ends, total];
        events.push({ type: 'end', total, end: ctx.end });
        context = { ...context, ends, endDone: true };
        if (ends.length >= ENDS) {
            events.push({ type: 'over', total: ends.reduce((sum, e) => sum + e, 0), tens: context.tens, xs: context.xs });
            context = { ...context, over: true };
        }
    }
    return { context, events };
}

export function next(ctx: ArcheryContext): Step {
    if (ctx.over || !ctx.endDone) return same(ctx);
    return same({ ...ctx, end: ctx.end + 1, arrows: [], endDone: false });
}
