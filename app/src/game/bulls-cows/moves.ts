/** „Бикове и крави“ as pure steps: typing a guess, scoring it, the end. */
import { levelOf, randomSecret, score, validCode } from './rules';
import type { BullsCowsContext, BullsCowsEmitted } from './types';

export interface Step {
    context: BullsCowsContext;
    events: BullsCowsEmitted[];
}

export interface BullsCowsInput {
    level?: string;
    random?: () => number;
    /** A fixed secret (tests). */
    secret?: string;
}

export function createContext(input: BullsCowsInput = {}): BullsCowsContext {
    const level = input.level ?? 'medium';
    const { digits, tries } = levelOf(level);
    const random = input.random ?? Math.random;
    const secret = input.secret && validCode(input.secret, digits) ? input.secret : randomSecret(digits, random);
    return { level, digits, tries, secret, guesses: [], entry: '', result: null, random };
}

export function newGame(ctx: BullsCowsContext, level: string): Step {
    const context = createContext({ level, random: ctx.random });
    return { context, events: [{ type: 'started', level, digits: context.digits, tries: context.tries }] };
}

/** A digit onto the guess (not twice, not past its length). */
export function key(ctx: BullsCowsContext, digit: string): Step {
    if (ctx.result || !/^[0-9]$/.test(digit) || ctx.entry.includes(digit) || ctx.entry.length >= ctx.digits) return { context: ctx, events: [] };
    const entry = ctx.entry + digit;
    return { context: { ...ctx, entry }, events: [{ type: 'typed', entry }] };
}

export function back(ctx: BullsCowsContext): Step {
    if (ctx.result || !ctx.entry) return { context: ctx, events: [] };
    const entry = ctx.entry.slice(0, -1);
    return { context: { ...ctx, entry }, events: [{ type: 'typed', entry }] };
}

/** The typed guess is scored; all bulls win, the last try without them loses. */
export function guess(ctx: BullsCowsContext): Step {
    if (ctx.result) return { context: ctx, events: [] };
    if (!validCode(ctx.entry, ctx.digits)) return { context: ctx, events: [{ type: 'denied', reason: 'short' }] };
    if (ctx.guesses.some((g) => g.guess === ctx.entry)) return { context: ctx, events: [{ type: 'denied', reason: 'repeat' }] };
    const { bulls, cows } = score(ctx.secret, ctx.entry);
    const guesses = [...ctx.guesses, { guess: ctx.entry, bulls, cows }];
    const result = bulls === ctx.digits ? 'won' : guesses.length >= ctx.tries ? 'lost' : null;
    const events: BullsCowsEmitted[] = [{ type: 'guessed', guess: ctx.entry, bulls, cows, tries: guesses.length }];
    if (result) events.push({ type: 'over', result, secret: ctx.secret, tries: guesses.length });
    return { context: { ...ctx, guesses, entry: '', result }, events };
}
