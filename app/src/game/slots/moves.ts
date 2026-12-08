/** „Слот“ as pure steps: the bank, the bet, a spin and its line wins. */
import { CASINO_BETS, START_BALANCE, startBalance, stepBet } from '../casino-kit/bank';
import { LINES, gridOf, lineWins } from './rules';
import type { SlotsContext, SlotsEmitted } from './types';

export interface Step {
    context: SlotsContext;
    events: SlotsEmitted[];
}

export interface SlotsInput {
    balance?: number;
    bet?: number;
    lines?: number;
}

export const LINE_CHOICES: readonly number[] = [1, 5, 10];

export function createContext(input: SlotsInput = {}): SlotsContext {
    const lines = LINE_CHOICES.includes(input.lines ?? -1) ? (input.lines as number) : LINES.length;
    return { balance: startBalance(input.balance, CASINO_BETS[0]), bet: CASINO_BETS.includes(input.bet ?? -1) ? (input.bet as number) : CASINO_BETS[1], lines, grid: gridOf([0, 6, 12, 18, 24]), wins: [], lastWin: null, spins: 0 };
}

export function broke(ctx: SlotsContext): boolean {
    return ctx.balance < CASINO_BETS[0];
}

/** The bet of one line (the whole bet split evenly; every bet divides by 1, 5 and 10). */
export function lineBet(ctx: SlotsContext): number {
    return ctx.bet / ctx.lines;
}

/** A spin: the bet leaves the bank; the stops (random from the game) give the window. */
export function spin(ctx: SlotsContext, stops: number[]): Step {
    if (ctx.balance < ctx.bet) return { context: ctx, events: [{ type: 'denied', reason: 'balance' }] };
    const grid = gridOf(stops);
    const context = { ...ctx, balance: ctx.balance - ctx.bet, grid, wins: lineWins(grid, ctx.lines), spins: ctx.spins + 1 };
    return { context, events: [{ type: 'spun', grid, bet: ctx.bet, balance: context.balance }] };
}

/** The reels stopped: every paying line pays its bet × the pay table. */
export function settle(ctx: SlotsContext): Step {
    const each = lineBet(ctx);
    const win = Math.round(ctx.wins.reduce((sum, w) => sum + w.pay * each, 0));
    const context = { ...ctx, balance: ctx.balance + win, lastWin: win };
    const events: SlotsEmitted[] = [{ type: 'paid', wins: ctx.wins, lineBet: each, win, balance: context.balance }];
    if (broke(context)) events.push({ type: 'broke' });
    return { context, events };
}

export function betStep(ctx: SlotsContext, step: number): Step {
    const bet = stepBet(CASINO_BETS, ctx.bet, step);
    return bet === ctx.bet ? { context: ctx, events: [] } : { context: { ...ctx, bet }, events: [{ type: 'betChanged', bet }] };
}

export function setLines(ctx: SlotsContext, lines: number): Step {
    if (!LINE_CHOICES.includes(lines)) return { context: ctx, events: [] };
    return { context: { ...ctx, lines, wins: [] }, events: [{ type: 'linesChanged', lines }] };
}

export function refill(ctx: SlotsContext): Step {
    if (!broke(ctx)) return { context: ctx, events: [] };
    return { context: { ...ctx, balance: START_BALANCE, lastWin: null }, events: [{ type: 'refilled', balance: START_BALANCE }] };
}
