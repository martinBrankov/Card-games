/** „Бисерна змия“ as pure steps over the game's context: a new game, a track, a frame of the run, a shot, a swap, the next track, a retry. */
import { newRun, shoot as shootRun, step, swap as swapRun, type RunStep, type SnakeMode } from './snake';
import type { PearlSnakeContext, PearlSnakeEmitted } from './types';

export interface Step {
    context: PearlSnakeContext;
    events: PearlSnakeEmitted[];
}

export interface PearlSnakeInput {
    mode?: SnakeMode;
    seed?: number;
}

/** The seed of the `stage`-th track of a game (a retry of the same track brings the same snake). */
export function stageSeed(seed: number, stage: number): number {
    return (seed ^ Math.imul(stage + 1, 0x9e3779b1)) >>> 0;
}

/** The `stage`-th track with `total` points from before. */
function startStage(mode: SnakeMode, seed: number, stage: number, total: number): Step {
    const run = newRun(mode, stage, stageSeed(seed, stage));
    return { context: { mode, seed, stage, total, run }, events: [{ type: 'stage', stage, track: run.track }] };
}

/** A new game: the first track, no points. */
export function newGame(mode: SnakeMode, seed: number): Step {
    return startStage(mode, seed, 0, 0);
}

export function createContext(input: PearlSnakeInput = {}): PearlSnakeContext {
    return newGame(input.mode ?? 'medium', input.seed ?? 1).context;
}

/** The run's events as the game's (the score where it ends). */
function withRun(ctx: PearlSnakeContext, s: RunStep): Step {
    const context = { ...ctx, run: s.run };
    const score = ctx.total + s.run.points;
    const events: PearlSnakeEmitted[] = s.events.map((e) => (e.type === 'cleared' ? { ...e, score } : e));
    return { context, events };
}

/** `dt` s of the run; the moment the last pearl of a losing snake is gone, the game is lost. */
export function tick(ctx: PearlSnakeContext, dt: number): Step {
    const s = withRun(ctx, step(ctx.run, dt));
    if (ctx.run.over === 'lost' && ctx.run.pearls.length && !s.context.run.pearls.length) s.events.push({ type: 'lost', score: ctx.total + ctx.run.points });
    return s;
}

export function shoot(ctx: PearlSnakeContext, angle: number): Step {
    return withRun(ctx, shootRun(ctx.run, angle));
}

export function swap(ctx: PearlSnakeContext): Step {
    return withRun(ctx, swapRun(ctx.run));
}

/** After a cleared track: the next one, with its points kept. */
export function nextStage(ctx: PearlSnakeContext): Step {
    return startStage(ctx.mode, ctx.seed, ctx.stage + 1, ctx.total + ctx.run.points);
}

/** After a lost track: the same one again, its points gone. */
export function retry(ctx: PearlSnakeContext): Step {
    return startStage(ctx.mode, ctx.seed, ctx.stage, ctx.total);
}
