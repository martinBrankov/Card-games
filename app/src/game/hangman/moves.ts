import { isLetter, pickWord, solved } from './rules';
import type { HangmanContext, HangmanEmitted } from './types';

export interface Step {
    context: HangmanContext;
    events: HangmanEmitted[];
}

export interface HangmanInput {
    words: Record<string, readonly string[]>;
    maxWrong?: number;
    random?: () => number;
    /** A fixed word (tests). */
    word?: { word: string; category: string };
}

export const DEFAULT_MAX_WRONG = 7;
/** How many past words are not given again. */
const RECENT = 30;

export function createContext(input: HangmanInput): HangmanContext {
    const { word, category } = input.word ?? pickWord(input.words, [], input.random ?? Math.random);
    return { word: word.toUpperCase(), category, guessed: [], wrong: 0, maxWrong: input.maxWrong ?? DEFAULT_MAX_WRONG, streak: 0, wins: 0, losses: 0, recent: [word.toUpperCase()] };
}

/** The next word (the score of the visit stays). */
export function newWord(ctx: HangmanContext, words: Record<string, readonly string[]>, random: () => number = Math.random): Step {
    const { word, category } = pickWord(words, ctx.recent, random);
    const context: HangmanContext = { ...ctx, word, category, guessed: [], wrong: 0, recent: [...ctx.recent, word].slice(-RECENT) };
    return { context, events: [{ type: 'started', category, length: [...word].filter(isLetter).length }] };
}

export const won = (ctx: HangmanContext) => solved(ctx.word, ctx.guessed);
export const lost = (ctx: HangmanContext) => !won(ctx) && ctx.wrong >= ctx.maxWrong;

/** Tries a letter: a hit shows it everywhere in the word, a miss adds a part to the figure. */
export function guess(ctx: HangmanContext, letter: string): Step {
    const ch = letter.toUpperCase();
    if (won(ctx) || lost(ctx) || !isLetter(ch) || ctx.guessed.includes(ch)) return { context: ctx, events: [] };
    const guessed = [...ctx.guessed, ch];
    const count = [...ctx.word].filter((c) => c === ch).length;
    if (count) {
        let context: HangmanContext = { ...ctx, guessed };
        const events: HangmanEmitted[] = [{ type: 'hit', letter: ch, count }];
        if (won(context)) {
            context = { ...context, streak: ctx.streak + 1, wins: ctx.wins + 1 };
            events.push({ type: 'won', word: ctx.word, streak: context.streak });
        }
        return { context, events };
    }
    let context: HangmanContext = { ...ctx, guessed, wrong: ctx.wrong + 1 };
    const events: HangmanEmitted[] = [{ type: 'miss', letter: ch, wrong: context.wrong }];
    if (lost(context)) {
        context = { ...context, streak: 0, losses: ctx.losses + 1 };
        events.push({ type: 'lost', word: ctx.word });
    }
    return { context, events };
}
