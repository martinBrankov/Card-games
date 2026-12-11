/** „Зарове“ as pure steps: the bank, the stakes, a roll and its settlement. */
import { CASINO_BETS, START_BALANCE, startBalance, stepBet } from '../casino-kit/bank';
import { resolve, type BetKind } from './rules';
import type { CrapsContext, CrapsEmitted } from './types';

export interface Step {
    context: CrapsContext;
    events: CrapsEmitted[];
}

export interface CrapsInput {
    balance?: number;
    unit?: number;
}

export function createContext(input: CrapsInput = {}): CrapsContext {
    return { balance: startBalance(input.balance, CASINO_BETS[0]), unit: CASINO_BETS.includes(input.unit ?? -1) ? (input.unit as number) : CASINO_BETS[0], stakes: { pass: 0, dontPass: 0, field: 0 }, fieldOn: false, point: null, lastRoll: null, rolls: 0 };
}

export const broke = (ctx: CrapsContext) => ctx.balance < CASINO_BETS[0] && !ctx.stakes.pass && !ctx.stakes.dontPass;

/** Puts a bet on or takes it off: the line bets only before a point (they stay on until settled), the field any time. */
export function toggle(ctx: CrapsContext, bet: BetKind): Step {
    if (bet === 'field') return { context: { ...ctx, fieldOn: !ctx.fieldOn }, events: [{ type: 'toggled', bet, on: !ctx.fieldOn }] };
    if (ctx.point !== null) return { context: ctx, events: [{ type: 'denied', reason: 'locked' }] };
    const stakes = { ...ctx.stakes };
    let balance = ctx.balance;
    const other: BetKind = bet === 'pass' ? 'dontPass' : 'pass';
    if (stakes[bet] > 0) {
        balance += stakes[bet];
        stakes[bet] = 0;
        return { context: { ...ctx, balance, stakes }, events: [{ type: 'toggled', bet, on: false }] };
    }
    // the two line bets exclude each other
    balance += stakes[other];
    stakes[other] = 0;
    if (balance < ctx.unit) return { context: ctx, events: [{ type: 'denied', reason: 'balance' }] };
    stakes[bet] = ctx.unit;
    balance -= ctx.unit;
    return { context: { ...ctx, balance, stakes }, events: [{ type: 'toggled', bet, on: true }] };
}

/** A roll (the dice from the game): the field stake is taken, every bet it decides is paid or lost. */
export function roll(ctx: CrapsContext, dice: [number, number]): Step {
    let balance = ctx.balance;
    let fieldOn = ctx.fieldOn;
    let field = 0;
    if (fieldOn) {
        if (balance >= ctx.unit) {
            field = ctx.unit;
            balance -= ctx.unit;
        } else fieldOn = false;
    }
    if (!field && !ctx.stakes.pass && !ctx.stakes.dontPass) return { context: ctx, events: [{ type: 'denied', reason: ctx.fieldOn ? 'balance' : 'noBet' }] };
    const r = resolve(ctx.point, { ...ctx.stakes, field }, dice[0], dice[1]);
    const stakes = { ...ctx.stakes, field: 0 };
    for (const res of r.results) {
        balance += res.returned;
        if (res.bet !== 'field' && res.outcome !== 'push') stakes[res.bet] = 0;
        if (res.bet !== 'field' && res.outcome === 'push') stakes[res.bet] = 0;
    }
    const context = { ...ctx, balance, stakes, fieldOn, point: r.point, lastRoll: dice, rolls: ctx.rolls + 1 };
    const events: CrapsEmitted[] = [{ type: 'rolled', dice, sum: dice[0] + dice[1], results: r.results, point: r.point, pointSet: r.pointSet, balance }];
    if (broke(context)) events.push({ type: 'broke' });
    return { context, events };
}

export function betStep(ctx: CrapsContext, step: number): Step {
    const unit = stepBet(CASINO_BETS, ctx.unit, step);
    return unit === ctx.unit ? { context: ctx, events: [] } : { context: { ...ctx, unit }, events: [{ type: 'betChanged', unit }] };
}

export function refill(ctx: CrapsContext): Step {
    if (!broke(ctx)) return { context: ctx, events: [] };
    return { context: { ...ctx, balance: START_BALANCE }, events: [{ type: 'refilled', balance: START_BALANCE }] };
}
