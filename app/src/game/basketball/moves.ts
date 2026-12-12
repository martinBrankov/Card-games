/**
 * „Баскетбол“ as pure steps: a throw starts the clock and puts a ball in the air, a shot's result scores (the
 * streak, the next spot), the clock runs down – at zero the game ends, after the ball in the air lands.
 */
import { GAME_SECONDS, FIRE_AT, nextSpot, pointsFor } from './rules';
import type { BasketballContext, BasketballEmitted } from './types';

export interface Step {
    context: BasketballContext;
    events: BasketballEmitted[];
}

export interface BasketballInput {
    level?: string;
    seed?: number;
}

const same = (context: BasketballContext): Step => ({ context, events: [] });

export function createContext(input: BasketballInput = {}): BasketballContext {
    const level = input.level ?? 'easy';
    const spot = nextSpot(level, Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646)));
    return { level, score: 0, made: 0, shots: 0, streak: 0, timeLeft: GAME_SECONDS, started: false, inFlight: false, spot: spot.x, seed: spot.seed, over: false };
}

export function newGame(_ctx: BasketballContext, level: string, seed?: number): Step {
    return { context: createContext({ level, seed }), events: [{ type: 'started', level }] };
}

export function thrown(ctx: BasketballContext): Step {
    if (ctx.over || ctx.inFlight || ctx.timeLeft <= 0) return same(ctx);
    return same({ ...ctx, started: true, inFlight: true, shots: ctx.shots + 1 });
}

function end(ctx: BasketballContext, events: BasketballEmitted[]): Step {
    events.push({ type: 'over', score: ctx.score, made: ctx.made, shots: ctx.shots });
    return { context: { ...ctx, over: true }, events };
}

/** A shot's result: the points (the streak doubles them), the next spot; the end if the time is up. */
export function shot(ctx: BasketballContext, made: boolean, clean: boolean, far: boolean): Step {
    if (ctx.over || !ctx.inFlight) return same(ctx);
    const points = pointsFor({ made, clean, far }, ctx.streak);
    const spot = nextSpot(ctx.level, ctx.seed);
    const next: BasketballContext = { ...ctx, inFlight: false, score: ctx.score + points, made: ctx.made + (made ? 1 : 0), streak: made ? ctx.streak + 1 : 0, spot: spot.x, seed: spot.seed };
    const events: BasketballEmitted[] = [made ? { type: 'scored', points, clean, far, fire: ctx.streak + 1 >= FIRE_AT } : { type: 'missed' }];
    return next.timeLeft <= 0 ? end(next, events) : { context: next, events };
}

/** The clock (only after the first shot). */
export function tick(ctx: BasketballContext, dt: number): Step {
    if (ctx.over || !ctx.started || ctx.timeLeft <= 0) return same(ctx);
    const timeLeft = Math.max(0, ctx.timeLeft - dt);
    const next = { ...ctx, timeLeft };
    if (timeLeft > 0) return same(next);
    const events: BasketballEmitted[] = [{ type: 'buzzer' }];
    return ctx.inFlight ? { context: next, events } : end(next, events);
}
