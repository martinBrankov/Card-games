/** „Кено“ as pure steps: picking numbers, a round of 20 balls, its pay. */
import { CASINO_BETS, START_BALANCE, startBalance, stepBet } from '../casino-kit/bank';
import { DRAWN, MAX_PICKS, NUMBERS, hitsOf, multiplier } from './rules';
import type { KenoContext, KenoEmitted } from './types';

export interface Step {
    context: KenoContext;
    events: KenoEmitted[];
}

export interface KenoInput {
    balance?: number;
    bet?: number;
    picks?: number[];
}

const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= NUMBERS;

export function createContext(input: KenoInput = {}): KenoContext {
    const picks = [...new Set((input.picks ?? []).filter(valid))].slice(0, MAX_PICKS);
    return { balance: startBalance(input.balance, CASINO_BETS[0]), bet: CASINO_BETS.includes(input.bet ?? -1) ? (input.bet as number) : CASINO_BETS[0], picks, drawn: [], lastWin: null, rounds: 0 };
}

export function broke(ctx: KenoContext): boolean {
    return ctx.balance < CASINO_BETS[0];
}

/** A number on or off the ticket (the last round's balls go off the board). */
export function toggle(ctx: KenoContext, n: number): Step {
    if (!valid(n)) return { context: ctx, events: [] };
    const on = ctx.picks.includes(n);
    if (!on && ctx.picks.length >= MAX_PICKS) return { context: ctx, events: [{ type: 'denied', reason: 'full' }] };
    const picks = on ? ctx.picks.filter((p) => p !== n) : [...ctx.picks, n];
    return { context: { ...ctx, picks, drawn: [] }, events: [{ type: 'picked', picks }] };
}

/** Random numbers in place of the ticket (the game rolls them). */
export function quick(ctx: KenoContext, numbers: number[]): Step {
    const picks = [...new Set(numbers.filter(valid))].slice(0, MAX_PICKS);
    if (!picks.length) return { context: ctx, events: [] };
    return { context: { ...ctx, picks, drawn: [] }, events: [{ type: 'picked', picks }] };
}

export function clearPicks(ctx: KenoContext): Step {
    return { context: { ...ctx, picks: [], drawn: [] }, events: [{ type: 'picked', picks: [] }] };
}

/** A round: the bet leaves the bank, the 20 balls (drawn by the game) are set. */
export function play(ctx: KenoContext, drawn: number[]): Step {
    if (!ctx.picks.length) return { context: ctx, events: [{ type: 'denied', reason: 'noPicks' }] };
    if (ctx.balance < ctx.bet) return { context: ctx, events: [{ type: 'denied', reason: 'balance' }] };
    const balls = [...new Set(drawn.filter(valid))].slice(0, DRAWN);
    const context = { ...ctx, balance: ctx.balance - ctx.bet, drawn: balls, rounds: ctx.rounds + 1 };
    return { context, events: [{ type: 'played', picks: ctx.picks, drawn: balls, bet: ctx.bet, balance: context.balance }] };
}

/** The balls are all shown: the hits pay by the table of the ticket's size. */
export function settle(ctx: KenoContext): Step {
    const hits = hitsOf(ctx.picks, ctx.drawn);
    const m = multiplier(ctx.picks.length, hits.length);
    const win = Math.round(ctx.bet * m);
    const context = { ...ctx, balance: ctx.balance + win, lastWin: win };
    const events: KenoEmitted[] = [{ type: 'paid', hits, picks: ctx.picks.length, multiplier: m, win, balance: context.balance }];
    if (broke(context)) events.push({ type: 'broke' });
    return { context, events };
}

export function betStep(ctx: KenoContext, step: number): Step {
    const bet = stepBet(CASINO_BETS, ctx.bet, step);
    return bet === ctx.bet ? { context: ctx, events: [] } : { context: { ...ctx, bet }, events: [{ type: 'betChanged', bet }] };
}

export function refill(ctx: KenoContext): Step {
    if (!broke(ctx)) return { context: ctx, events: [] };
    return { context: { ...ctx, balance: START_BALANCE, lastWin: null }, events: [{ type: 'refilled', balance: START_BALANCE }] };
}
