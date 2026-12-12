/**
 * „Броене“ as pure steps: a number tile chosen (the right one solves the question, a wrong one is counted once),
 * the next question after a right answer (ADVANCE) – the last one ends the round with stars –, a new round.
 */
import { LEVELS, makeRound, starsFor } from './rules';
import type { CountingContext, CountingEmitted } from './types';

export interface Step {
    context: CountingContext;
    events: CountingEmitted[];
}

export interface CountingInput {
    level?: string;
    seed?: number;
}

const levelOf = (level: string | undefined) => (level && LEVELS[level] ? level : 'easy');
const same = (context: CountingContext): Step => ({ context, events: [] });

export const questionEvent = (c: CountingContext): CountingEmitted => ({ type: 'question', level: c.level, at: c.at, of: c.questions.length });

export function createContext(input: CountingInput = {}, wins = 0): CountingContext {
    const level = levelOf(input.level);
    const round = makeRound(level, Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646)));
    return { level, questions: round.questions, at: 0, tried: [], solved: false, mistakes: 0, wins, seed: round.seed, done: false };
}

/** A new round of a level (the stars of this visit stay when the level stays). */
export function newRound(ctx: CountingContext | null, level: string, seed?: number): Step {
    const context = createContext({ level, seed: seed ?? ctx?.seed }, ctx && ctx.level === levelOf(level) ? ctx.wins : 0);
    return { context, events: [questionEvent(context)] };
}

export function choose(ctx: CountingContext, index: number): Step {
    const q = ctx.questions[ctx.at];
    if (ctx.done || ctx.solved || !q || index < 0 || index >= q.choices.length || ctx.tried.includes(index)) return same(ctx);
    if (index === q.answer) return { context: { ...ctx, solved: true }, events: [{ type: 'right', index, count: q.count }] };
    return { context: { ...ctx, tried: [...ctx.tried, index], mistakes: ctx.mistakes + 1 }, events: [{ type: 'wrong', index }] };
}

/** After a right answer: the next question, or the end of the round. */
export function advance(ctx: CountingContext): Step {
    if (!ctx.solved || ctx.done) return same(ctx);
    if (ctx.at + 1 < ctx.questions.length) {
        const context = { ...ctx, at: ctx.at + 1, tried: [], solved: false };
        return { context, events: [questionEvent(context)] };
    }
    return { context: { ...ctx, wins: ctx.wins + 1, done: true }, events: [{ type: 'done', stars: starsFor(ctx.mistakes) }] };
}
