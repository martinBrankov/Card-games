/** „Дума от 5 букви“ as pure steps: typing, a guess (a word not in the list only when the player insists), the end. */
import { LENGTH, TRIES, pickSecret, score } from './rules';
import { ALLOWED } from './words';
import type { FiveLettersContext, FiveLettersEmitted } from './types';

export interface Step {
    context: FiveLettersContext;
    events: FiveLettersEmitted[];
}

export interface FiveLettersInput {
    level?: string;
    random?: () => number;
    /** A fixed secret (tests). */
    secret?: string;
}

export function createContext(input: FiveLettersInput = {}): FiveLettersContext {
    const level = input.level ?? 'medium';
    return { level, tries: TRIES[level] ?? TRIES.medium, secret: input.secret ?? pickSecret(input.random ?? Math.random), guesses: [], entry: '', result: null };
}

export function newGame(ctx: FiveLettersContext, level: string, random: () => number = Math.random): Step {
    const context = { ...createContext({ level }), secret: pickSecret(random, ctx.secret) };
    return { context, events: [{ type: 'started', level, tries: context.tries }] };
}

export function key(ctx: FiveLettersContext, letter: string): Step {
    const l = letter.toUpperCase();
    if (ctx.result || ctx.entry.length >= LENGTH || !/^[А-Я]$/.test(l)) return { context: ctx, events: [] };
    const entry = ctx.entry + l;
    return { context: { ...ctx, entry }, events: [{ type: 'typed', entry }] };
}

export function back(ctx: FiveLettersContext): Step {
    if (ctx.result || !ctx.entry) return { context: ctx, events: [] };
    const entry = ctx.entry.slice(0, -1);
    return { context: { ...ctx, entry }, events: [{ type: 'typed', entry }] };
}

/** The typed word marked; all in place wins, the last try lost. */
export function guess(ctx: FiveLettersContext, force = false): Step {
    if (ctx.result) return { context: ctx, events: [] };
    const word = ctx.entry;
    if (word.length < LENGTH) return { context: ctx, events: [{ type: 'denied', reason: 'short', word }] };
    if (!ALLOWED.has(word) && !force) return { context: ctx, events: [{ type: 'denied', reason: 'unknown', word }] };
    const marks = score(ctx.secret, word);
    const guesses = [...ctx.guesses, { word, marks }];
    const result = word === ctx.secret ? 'won' : guesses.length >= ctx.tries ? 'lost' : null;
    const events: FiveLettersEmitted[] = [{ type: 'guessed', word, marks, row: guesses.length - 1 }];
    if (result) events.push({ type: 'over', result, secret: ctx.secret, tries: guesses.length });
    return { context: { ...ctx, guesses, entry: '', result }, events };
}
