/** „Колело на късмета“ as pure steps: the bank, the bet, a spin, its pay. */
import { CASINO_BETS, START_BALANCE, startBalance, stepBet } from '../casino-kit/bank';
import { SECTORS, payout, sectorOf, type WheelRisk } from './rules';
import type { WheelContext, WheelEmitted } from './types';

export interface Step {
    context: WheelContext;
    events: WheelEmitted[];
}

export interface WheelInput {
    balance?: number;
    bet?: number;
    risk?: WheelRisk;
}

export function createContext(input: WheelInput = {}): WheelContext {
    return { balance: startBalance(input.balance, CASINO_BETS[0]), bet: CASINO_BETS.includes(input.bet ?? -1) ? (input.bet as number) : CASINO_BETS[1], risk: input.risk ?? 'medium', sector: null, lastWin: null, spins: 0 };
}

export function broke(ctx: WheelContext): boolean {
    return ctx.balance < CASINO_BETS[0];
}

/** A spin: the bet leaves the bank, the roll picks the sector (the wheel then turns to it). */
export function spin(ctx: WheelContext, roll: number): Step {
    if (ctx.balance < ctx.bet) return { context: ctx, events: [{ type: 'denied', reason: 'balance' }] };
    const sector = sectorOf(ctx.risk, roll);
    const context = { ...ctx, balance: ctx.balance - ctx.bet, sector, spins: ctx.spins + 1 };
    return { context, events: [{ type: 'spun', sector, bet: ctx.bet, balance: context.balance }] };
}

/** The wheel stopped: its sector pays the bet × its number. */
export function settle(ctx: WheelContext): Step {
    if (ctx.sector === null) return { context: ctx, events: [] };
    const win = payout(ctx.bet, ctx.risk, ctx.sector);
    const context = { ...ctx, balance: ctx.balance + win, lastWin: win };
    const events: WheelEmitted[] = [{ type: 'paid', sector: ctx.sector, multiplier: SECTORS[ctx.risk][ctx.sector], win, balance: context.balance }];
    if (broke(context)) events.push({ type: 'broke' });
    return { context, events };
}

export function betStep(ctx: WheelContext, step: number): Step {
    const bet = stepBet(CASINO_BETS, ctx.bet, step);
    return bet === ctx.bet ? { context: ctx, events: [] } : { context: { ...ctx, bet }, events: [{ type: 'betChanged', bet }] };
}

export function setRisk(ctx: WheelContext, risk: WheelRisk): Step {
    return { context: { ...ctx, risk, sector: null }, events: [{ type: 'riskChanged', risk }] };
}

export function refill(ctx: WheelContext): Step {
    if (!broke(ctx)) return { context: ctx, events: [] };
    return { context: { ...ctx, balance: START_BALANCE, lastWin: null }, events: [{ type: 'refilled', balance: START_BALANCE }] };
}
