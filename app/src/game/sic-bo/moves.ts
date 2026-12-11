/** „Сик бо“ as pure steps: the bank, the bets on the table, a roll and its pay. */
import { CASINO_BETS, START_BALANCE, startBalance, stepBet } from '../casino-kit/bank';
import { BET_IDS, payout, type BetId } from './rules';
import type { SicBoContext, SicBoEmitted } from './types';

export interface Step {
    context: SicBoContext;
    events: SicBoEmitted[];
}

export interface SicBoInput {
    balance?: number;
    unit?: number;
}

export function createContext(input: SicBoInput = {}): SicBoContext {
    return { balance: startBalance(input.balance, CASINO_BETS[0]), unit: CASINO_BETS.includes(input.unit ?? -1) ? (input.unit as number) : CASINO_BETS[0], placed: [], lastDice: null, lastWin: null, rolls: 0 };
}

export const broke = (ctx: SicBoContext) => ctx.balance < CASINO_BETS[0];
export const staked = (ctx: SicBoContext) => ctx.placed.length * ctx.unit;

export function toggle(ctx: SicBoContext, bet: BetId): Step {
    if (!BET_IDS.includes(bet)) return { context: ctx, events: [] };
    const placed = ctx.placed.includes(bet) ? ctx.placed.filter((b) => b !== bet) : [...ctx.placed, bet];
    return { context: { ...ctx, placed }, events: [] };
}

export const clear = (ctx: SicBoContext): Step => ({ context: { ...ctx, placed: [] }, events: [] });

/** A roll (three dice from the game): every placed bet is staked, then paid or lost; the bets stay on. */
export function roll(ctx: SicBoContext, dice: readonly number[]): Step {
    if (!ctx.placed.length) return { context: ctx, events: [{ type: 'denied', reason: 'noBet' }] };
    const stake = staked(ctx);
    if (ctx.balance < stake) return { context: ctx, events: [{ type: 'denied', reason: 'balance' }] };
    const three = dice.slice(0, 3);
    const winners = ctx.placed.filter((b) => payout(b, three, ctx.unit) > 0);
    const returned = ctx.placed.reduce((sum, b) => sum + payout(b, three, ctx.unit), 0);
    const balance = ctx.balance - stake + returned;
    const context = { ...ctx, balance, lastDice: three, lastWin: returned, rolls: ctx.rolls + 1 };
    const events: SicBoEmitted[] = [{ type: 'rolled', dice: three, staked: stake, returned, winners, balance }];
    if (broke(context)) events.push({ type: 'broke' });
    return { context, events };
}

export function betStep(ctx: SicBoContext, step: number): Step {
    const unit = stepBet(CASINO_BETS, ctx.unit, step);
    return unit === ctx.unit ? { context: ctx, events: [] } : { context: { ...ctx, unit }, events: [{ type: 'betChanged', unit }] };
}

export function refill(ctx: SicBoContext): Step {
    if (!broke(ctx)) return { context: ctx, events: [] };
    return { context: { ...ctx, balance: START_BALANCE }, events: [{ type: 'refilled', balance: START_BALANCE }] };
}
