/** „Плинко“ rules as pure steps: the bank, bets, drops and wins. */
import { BETS, MAX_BALLS, MULTIPLIERS, START_BALANCE, payout, type PlinkoRisk } from './rules';
import type { PlinkoContext, PlinkoEmitted } from './types';

export interface Step {
    context: PlinkoContext;
    events: PlinkoEmitted[];
}

export interface PlinkoInput {
    balance?: number;
    bet?: number;
    risk?: PlinkoRisk;
}

export function createContext(input: PlinkoInput = {}): PlinkoContext {
    const balance = input.balance !== undefined && input.balance >= BETS[0] ? Math.floor(input.balance) : START_BALANCE;
    return { balance, bet: BETS.includes(input.bet ?? -1) ? (input.bet as number) : BETS[1], risk: input.risk ?? 'medium', inFlight: 0, lastWin: null, lastMultiplier: null, dropped: 0 };
}

/** Out of chips: less than the smallest bet and no ball still falling. */
export function broke(ctx: PlinkoContext): boolean {
    return ctx.balance < BETS[0] && ctx.inFlight === 0;
}

/** A ball dropped: the bet leaves the bank. */
export function drop(ctx: PlinkoContext): Step {
    if (ctx.inFlight >= MAX_BALLS) return { context: ctx, events: [{ type: 'denied', reason: 'busy' }] };
    if (ctx.balance < ctx.bet) return { context: ctx, events: [{ type: 'denied', reason: 'balance' }] };
    const context = { ...ctx, balance: ctx.balance - ctx.bet, inFlight: ctx.inFlight + 1, dropped: ctx.dropped + 1 };
    return { context, events: [{ type: 'dropped', bet: ctx.bet, risk: ctx.risk, balance: context.balance }] };
}

/** A ball landed in a slot: its bet (and the risk it was dropped with) × the slot. */
export function land(ctx: PlinkoContext, slot: number, bet: number, risk: PlinkoRisk): Step {
    const win = payout(bet, risk, slot);
    const multiplier = MULTIPLIERS[risk][slot] ?? 0;
    const context = { ...ctx, balance: ctx.balance + win, inFlight: Math.max(0, ctx.inFlight - 1), lastWin: win, lastMultiplier: multiplier };
    const events: PlinkoEmitted[] = [{ type: 'landed', slot, multiplier, bet, win, balance: context.balance }];
    if (broke(context)) events.push({ type: 'broke' });
    return { context, events };
}

/** The next bet up or down (`step` ±1). */
export function betStep(ctx: PlinkoContext, step: number): Step {
    const i = Math.max(0, Math.min(BETS.length - 1, BETS.indexOf(ctx.bet) + Math.sign(step)));
    if (BETS[i] === ctx.bet) return { context: ctx, events: [] };
    return { context: { ...ctx, bet: BETS[i] }, events: [{ type: 'betChanged', bet: BETS[i] }] };
}

export function setRisk(ctx: PlinkoContext, risk: PlinkoRisk): Step {
    return { context: { ...ctx, risk }, events: [{ type: 'riskChanged', risk }] };
}

/** A full bank again (only when it ran out). */
export function refill(ctx: PlinkoContext): Step {
    if (!broke(ctx)) return { context: ctx, events: [] };
    return { context: { ...ctx, balance: START_BALANCE, lastWin: null, lastMultiplier: null }, events: [{ type: 'refilled', balance: START_BALANCE }] };
}
