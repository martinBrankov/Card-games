/** „Рулетка“ as pure steps: chips on the table, the spin, the pay. */
import { START_BALANCE, startBalance, stepBet } from '../casino-kit/bank';
import { CHIPS, SPOT_LIMIT, SPOTS, numberOf, settleBets } from './rules';
import type { RouletteContext, RouletteEmitted } from './types';

export interface Step {
    context: RouletteContext;
    events: RouletteEmitted[];
}

export interface RouletteInput {
    balance?: number;
    chip?: number;
}

export function createContext(input: RouletteInput = {}): RouletteContext {
    return { balance: startBalance(input.balance, CHIPS[0]), chip: CHIPS.includes(input.chip ?? -1) ? (input.chip as number) : CHIPS[1], bets: {}, lastBets: {}, result: null, lastWin: null, history: [] };
}

export function staked(bets: Readonly<Record<string, number>>): number {
    return Object.values(bets).reduce((a, b) => a + b, 0);
}

/** Out of chips: nothing on the table and less than the smallest chip. */
export function broke(ctx: RouletteContext): boolean {
    return ctx.balance < CHIPS[0] && staked(ctx.bets) === 0;
}

/** A chip on a spot (out of the bank). */
export function place(ctx: RouletteContext, spot: string): Step {
    if (!SPOTS.includes(spot)) return { context: ctx, events: [] };
    const chip = Math.min(ctx.chip, ctx.balance);
    if (chip <= 0) return { context: ctx, events: [{ type: 'denied', reason: 'balance' }] };
    const now = ctx.bets[spot] ?? 0;
    if (now + chip > SPOT_LIMIT) return { context: ctx, events: [{ type: 'denied', reason: 'limit' }] };
    const bets = { ...ctx.bets, [spot]: now + chip };
    const context = { ...ctx, bets, balance: ctx.balance - chip, result: null };
    return { context, events: [{ type: 'placed', spot, bets, balance: context.balance }] };
}

/** Every chip back to the bank. */
export function clear(ctx: RouletteContext): Step {
    const back = staked(ctx.bets);
    if (!back) return { context: ctx, events: [] };
    const context = { ...ctx, bets: {}, balance: ctx.balance + back };
    return { context, events: [{ type: 'cleared', balance: context.balance }] };
}

/** The last spin's bets again (as many as the bank allows, whole spots only). */
export function rebet(ctx: RouletteContext): Step {
    let context = clear(ctx).context;
    if (!staked(ctx.lastBets)) return { context: ctx, events: [] };
    const bets: Record<string, number> = {};
    let balance = context.balance;
    for (const [spot, amount] of Object.entries(ctx.lastBets)) {
        if (amount > balance) continue;
        bets[spot] = amount;
        balance -= amount;
    }
    if (!staked(bets)) return { context: ctx, events: [{ type: 'denied', reason: 'balance' }] };
    context = { ...context, bets, balance, result: null };
    return { context, events: [{ type: 'placed', spot: '', bets, balance }] };
}

export function chipStep(ctx: RouletteContext, step: number): Step {
    const chip = stepBet(CHIPS, ctx.chip, step);
    return chip === ctx.chip ? { context: ctx, events: [] } : { context: { ...ctx, chip }, events: [{ type: 'chipChanged', chip }] };
}

/** No more bets: the roll picks the number (the wheel then turns to it). */
export function spin(ctx: RouletteContext, roll: number): Step {
    const stake = staked(ctx.bets);
    if (!stake) return { context: ctx, events: [{ type: 'denied', reason: 'empty' }] };
    const number = numberOf(roll);
    return { context: { ...ctx, result: number }, events: [{ type: 'spun', number, stake, balance: ctx.balance }] };
}

/** The ball rests: the winning bets pay, the table is cleared (the bets are kept for „Повтори“). */
export function settle(ctx: RouletteContext): Step {
    if (ctx.result === null) return { context: ctx, events: [] };
    const stake = staked(ctx.bets);
    const { win, winners } = settleBets(ctx.bets, ctx.result);
    const context = { ...ctx, balance: ctx.balance + win, lastWin: win, lastBets: ctx.bets, bets: {}, history: [ctx.result, ...ctx.history].slice(0, 12) };
    const events: RouletteEmitted[] = [{ type: 'paid', number: ctx.result, win, stake, winners, balance: context.balance }];
    if (broke(context)) events.push({ type: 'broke' });
    return { context, events };
}

export function refill(ctx: RouletteContext): Step {
    if (!broke(ctx)) return { context: ctx, events: [] };
    return { context: { ...ctx, balance: START_BALANCE, lastWin: null, lastBets: {} }, events: [{ type: 'refilled', balance: START_BALANCE }] };
}
