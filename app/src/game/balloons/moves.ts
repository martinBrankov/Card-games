import { COLORS, LEVELS, WANTED_SHARE, pickTarget, randoms, starsFor, wanted, type Balloon, type Color } from './rules';
import type { BalloonsContext, BalloonsEmitted } from './types';

export interface Step {
    context: BalloonsContext;
    events: BalloonsEmitted[];
}

export interface BalloonsInput {
    level?: string;
    seed?: number;
}

const levelOf = (level: string | undefined) => (level && LEVELS[level] ? level : 'easy');

const started = (ctx: BalloonsContext): BalloonsEmitted => ({ type: 'started', level: ctx.level, mode: ctx.mode, goal: ctx.goal, target: ctx.target });

/** A round of a level: empty sky, a new colour to pop (never the last one). */
export function createContext(input: BalloonsInput = {}, before: Partial<BalloonsContext> = {}): BalloonsContext {
    const level = levelOf(input.level);
    const rules = LEVELS[level];
    const r = randoms(input.seed ?? before.seed ?? (Date.now() % 2147483646) + 1, 1);
    const target = rules.mode === 'color' ? pickTarget(before.target ?? null, r.values[0]) : null;
    return { level, mode: rules.mode, goal: rules.goal, target, count: 0, next: 1, sky: [], nextId: before.nextId ?? 1, seed: r.seed, mistakes: 0, wins: before.wins ?? 0, done: false };
}

export function newRound(ctx: BalloonsContext | null, level: string, seed?: number): Step {
    const context = createContext({ level, seed }, ctx ?? {});
    return { context, events: [started(context)] };
}

/** The next balloon to let go, or none (the sky is full, or nothing is left to number). */
export function spawn(ctx: BalloonsContext): Step {
    const rules = LEVELS[ctx.level];
    if (ctx.done || ctx.sky.length >= rules.max) return { context: ctx, events: [] };
    const r = randoms(ctx.seed, 4);
    const [pick, which, x, speed] = r.values;
    let kind: Color = COLORS[Math.floor(which * COLORS.length)];
    let label: string | undefined;
    if (ctx.mode === 'color' && ctx.target) {
        const others = COLORS.filter((c) => c !== ctx.target);
        kind = pick < WANTED_SHARE ? ctx.target : others[Math.floor(which * others.length)];
    }
    if (ctx.mode === 'numbers') {
        const shown = new Set(ctx.sky.map((b) => b.label));
        const left = Array.from({ length: ctx.goal - ctx.next + 1 }, (_, i) => String(ctx.next + i)).filter((n) => !shown.has(n));
        if (!left.length) return { context: { ...ctx, seed: r.seed }, events: [] };
        label = pick < WANTED_SHARE && left.includes(String(ctx.next)) ? String(ctx.next) : left[Math.floor(which * left.length)];
    }
    const balloon: Balloon = { id: ctx.nextId, kind, ...(label ? { label } : {}), x: 0.1 + x * 0.8, speed: rules.speed[0] + speed * (rules.speed[1] - rules.speed[0]) };
    return { context: { ...ctx, sky: [...ctx.sky, balloon], nextId: ctx.nextId + 1, seed: r.seed }, events: [{ type: 'spawned', balloon }] };
}

/** A tap on a balloon: the right one bursts and counts, another one only shakes. */
export function tap(ctx: BalloonsContext, id: number): Step {
    const balloon = ctx.sky.find((b) => b.id === id);
    if (ctx.done || !balloon) return { context: ctx, events: [] };
    if (!wanted(ctx.mode, balloon, ctx.target, ctx.next)) return { context: { ...ctx, mistakes: ctx.mistakes + 1 }, events: [{ type: 'wrong', id }] };
    const count = ctx.count + 1;
    const next = ctx.mode === 'numbers' ? ctx.next + 1 : ctx.next;
    const sky = ctx.sky.filter((b) => b.id !== id);
    const events: BalloonsEmitted[] = [{ type: 'popped', id, count, goal: ctx.goal, next }];
    if (count < ctx.goal) return { context: { ...ctx, sky, count, next }, events };
    const wins = ctx.wins + 1;
    events.push({ type: 'roundDone', stars: starsFor(ctx.mistakes), wins });
    return { context: { ...ctx, sky: [], count, next, wins, done: true }, events };
}

/** A balloon that flew away (a number comes again later). */
export function escaped(ctx: BalloonsContext, id: number): Step {
    if (!ctx.sky.some((b) => b.id === id)) return { context: ctx, events: [] };
    return { context: { ...ctx, sky: ctx.sky.filter((b) => b.id !== id) }, events: [] };
}
