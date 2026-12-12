/**
 * „Азбука“ as pure steps: a tile chosen (the right one solves the question, a wrong one is counted once), the
 * next question after a right answer (ADVANCE) – the last one ends the round with stars –, a new round.
 */
import { LEVELS, makeRound, starsFor } from './rules';
import type { AlphabetContext, AlphabetEmitted } from './types';

export interface Step {
    context: AlphabetContext;
    events: AlphabetEmitted[];
}

export interface AlphabetInput {
    level?: string;
    seed?: number;
}

const levelOf = (level: string | undefined) => (level && LEVELS[level] ? level : 'easy');
const same = (context: AlphabetContext): Step => ({ context, events: [] });

export const questionEvent = (c: AlphabetContext): AlphabetEmitted => {
    const q = c.questions[c.at];
    return { type: 'question', level: c.level, at: c.at, of: c.questions.length, word: q.word, choices: q.choices };
};

export function createContext(input: AlphabetInput = {}, wins = 0): AlphabetContext {
    const level = levelOf(input.level);
    const round = makeRound(level, Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646)));
    return { level, questions: round.questions, at: 0, tried: [], solved: false, mistakes: 0, wins, seed: round.seed, done: false };
}

/** A new round of a level (the stars of this visit stay when the level stays). */
export function newRound(ctx: AlphabetContext | null, level: string, seed?: number): Step {
    const context = createContext({ level, seed: seed ?? ctx?.seed }, ctx && ctx.level === levelOf(level) ? ctx.wins : 0);
    return { context, events: [questionEvent(context)] };
}

export function choose(ctx: AlphabetContext, index: number): Step {
    const q = ctx.questions[ctx.at];
    if (ctx.done || ctx.solved || !q || index < 0 || index >= q.choices.length || ctx.tried.includes(index)) return same(ctx);
    if (index === q.answer) return { context: { ...ctx, solved: true }, events: [{ type: 'right', index, word: q.word }] };
    return { context: { ...ctx, tried: [...ctx.tried, index], mistakes: ctx.mistakes + 1 }, events: [{ type: 'wrong', index }] };
}

/** After a right answer: the next question, or the end of the round. */
export function advance(ctx: AlphabetContext): Step {
    if (!ctx.solved || ctx.done) return same(ctx);
    if (ctx.at + 1 < ctx.questions.length) {
        const context = { ...ctx, at: ctx.at + 1, tried: [], solved: false };
        return { context, events: [questionEvent(context)] };
    }
    return { context: { ...ctx, wins: ctx.wins + 1, done: true }, events: [{ type: 'done', stars: starsFor(ctx.mistakes) }] };
}
