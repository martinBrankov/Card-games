/**
 * „Дузпи“ as pure steps: the player's kick (it strays by its power; the bot keeper reacts, maybe reads the side,
 * dives), the bot's kick planned when it is the player's turn to keep, the player's dive (or none) deciding it,
 * then the next turn – or the end.
 */
import { GOAL, KEEPER, LEVELS, decided, flightOf, keeperAt, outcome, randoms, spreadOf, type Point } from './rules';
import type { PenaltiesContext, PenaltiesEmitted, Plan } from './types';

export interface Step {
    context: PenaltiesContext;
    events: PenaltiesEmitted[];
}

export interface PenaltiesInput {
    level?: string;
    seed?: number;
}

const same = (context: PenaltiesContext): Step => ({ context, events: [] });

export function createContext(input: PenaltiesInput = {}): PenaltiesContext {
    return { level: input.level ?? 'easy', turn: 'shoot', player: [], bot: [], plan: null, shown: false, seed: Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646)), winner: null };
}

export function newGame(_ctx: PenaltiesContext, level: string, seed?: number): Step {
    return { context: createContext({ level, seed }), events: [{ type: 'started', level }] };
}

/** Where a kick really goes (the harder, the less exactly) and how long it flies; `a`, `b`: random. */
export function struck(x: number, y: number, power: number, a: number, b: number): { ball: Point; flight: number } {
    const spread = spreadOf(power) * Math.sqrt(a);
    const angle = b * Math.PI * 2;
    return { ball: { x: x + Math.cos(angle) * spread, y: Math.max(0.05, y + Math.sin(angle) * spread * 0.7) }, flight: flightOf(power) };
}

/** The player kicks at (x, y) with `power`: where it really goes, where the bot keeper gets, the outcome. */
export function shoot(ctx: PenaltiesContext, x: number, y: number, power: number): Step {
    if (ctx.winner || ctx.turn !== 'shoot' || ctx.shown) return same(ctx);
    const lv = LEVELS[ctx.level] ?? LEVELS.easy;
    const r = randoms(ctx.seed, 6);
    const [a, b, read, side, dx, dy] = r.values;
    const { ball, flight } = struck(x, y, power, a, b);
    // the keeper: reads the side (and dives near the ball) or guesses a side / stays
    let dive: Point | null;
    if (read < lv.reads) dive = { x: ball.x + (dx - 0.5) * 0.8, y: ball.y + (dy - 0.5) * 0.6 };
    else if (side < 0.15) dive = null;
    else dive = { x: (side < 0.575 ? -1 : 1) * (1 + dx * 2.2), y: 0.4 + dy * 1.6 };
    const keeper = keeperAt(dive, lv.reaction, flight, lv.speed);
    const result = outcome(ball, keeper);
    const player = [...ctx.player, result === 'goal'];
    const events: PenaltiesEmitted[] = [{ type: 'kick', by: 'player', ball, keeper, flight, outcome: result }];
    return finish({ ...ctx, seed: r.seed, player, shown: true }, events);
}

/** The bot's next kick: a side, how high, how far into the corner (by level), sometimes off target. */
export function plan(ctx: PenaltiesContext): { plan: Plan; seed: number } {
    const lv = LEVELS[ctx.level] ?? LEVELS.easy;
    const r = randoms(ctx.seed, 5);
    const [side, deep, high, miss, honest] = r.values;
    const dir = side < 0.5 ? -1 : 1;
    let ball = { x: dir * (0.6 + deep * lv.corners * (GOAL.half - 0.8)), y: 0.2 + high * 1.9 };
    if (miss < lv.misses) ball = { x: dir * (GOAL.half + 0.4 + deep * 0.6), y: 0.4 + high * 2.4 };
    const flight = 0.55 + deep * 0.25;
    // the run-up leans to the kick's side – honestly on the easy level, less so later
    const truth = honest < (ctx.level === 'easy' ? 0.85 : ctx.level === 'medium' ? 0.6 : 0.5);
    return { plan: { ball, flight, lean: truth ? dir : -dir }, seed: r.seed };
}

/** The player dives towards (x, y), starting `start` s after the kick (0 = at once). */
export function dive(ctx: PenaltiesContext, x: number | null, y: number | null, start: number): Step {
    if (ctx.winner || ctx.turn !== 'keep' || ctx.shown || !ctx.plan) return same(ctx);
    const lv = LEVELS[ctx.level] ?? LEVELS.easy;
    const target = x === null || y === null ? null : { x, y };
    const keeper = keeperAt(target, Math.max(0, start), ctx.plan.flight, lv.playerSpeed);
    const result = outcome(ctx.plan.ball, keeper);
    const bot = [...ctx.bot, result === 'goal'];
    const events: PenaltiesEmitted[] = [{ type: 'kick', by: 'bot', ball: ctx.plan.ball, keeper, flight: ctx.plan.flight, outcome: result }];
    return finish({ ...ctx, bot, shown: true }, events);
}

function finish(ctx: PenaltiesContext, events: PenaltiesEmitted[]): Step {
    const winner = decided(ctx.player, ctx.bot);
    if (winner) {
        events.push({ type: 'over', winner, player: ctx.player.filter(Boolean).length, bot: ctx.bot.filter(Boolean).length });
        return { context: { ...ctx, winner }, events };
    }
    return { context: ctx, events };
}

/** After a shown kick: the other turn (planning the bot's kick when the player keeps). */
export function next(ctx: PenaltiesContext): Step {
    if (ctx.winner || !ctx.shown) return same(ctx);
    const turn = ctx.turn === 'shoot' ? 'keep' : 'shoot';
    if (turn === 'shoot') return same({ ...ctx, turn, shown: false, plan: null });
    const p = plan(ctx);
    return { context: { ...ctx, turn, shown: false, plan: p.plan, seed: p.seed }, events: [{ type: 'aim', plan: p.plan }] };
}

export { KEEPER };
