/** „Полет“ as pure steps on the player's side: the bank, the bet of a round, the cash-out. The room is the server's. */
import { START_BALANCE, startBalance, stepBet } from '../casino-kit/bank';
import { AUTO_CHOICES, FLIGHT_BETS, payout } from './rules';
import type { FlightPhaseName } from './server/protocol';
import type { FlightContext, FlightEmitted } from './types';

export interface Step {
    context: FlightContext;
    events: FlightEmitted[];
}

export interface FlightInput {
    balance?: number;
    bet?: number;
    auto?: number;
}

export function createContext(input: FlightInput = {}): FlightContext {
    return {
        balance: startBalance(input.balance, FLIGHT_BETS[0]),
        bet: FLIGHT_BETS.includes(input.bet ?? -1) ? (input.bet as number) : FLIGHT_BETS[1],
        auto: AUTO_CHOICES.includes(input.auto ?? -1) ? (input.auto as number) : 0,
        round: 0,
        phase: 'waiting',
        stake: null,
        cashedAt: null,
        cashing: false,
        lastWin: null,
    };
}

export function broke(ctx: FlightContext): boolean {
    return ctx.balance < FLIGHT_BETS[0] && ctx.stake === null;
}

/** What the room says: a new round clears this round's bet; the end of a flight loses an open one. */
export function round(ctx: FlightContext, round: number, phase: FlightPhaseName): Step {
    if (round === ctx.round && phase === ctx.phase) return { context: ctx, events: [] };
    const events: FlightEmitted[] = [];
    let context = { ...ctx, round, phase };
    if (round !== ctx.round) context = { ...context, stake: null, cashedAt: null, cashing: false };
    if (phase === 'crashed' && ctx.phase === 'flying' && ctx.round === round && ctx.stake !== null && ctx.cashedAt === null) {
        context = { ...context, cashing: false };
        events.push({ type: 'lost', stake: ctx.stake });
        if (broke({ ...context, stake: null })) events.push({ type: 'broke' });
    }
    return { context, events };
}

/** A bet for the next flight: out of the bank now (back if the server refuses). */
export function place(ctx: FlightContext): Step {
    if (ctx.phase !== 'betting') return { context: ctx, events: [{ type: 'denied', reason: 'phase' }] };
    if (ctx.stake !== null) return { context: ctx, events: [{ type: 'denied', reason: 'placed' }] };
    if (ctx.balance < ctx.bet) return { context: ctx, events: [{ type: 'denied', reason: 'balance' }] };
    const context = { ...ctx, stake: ctx.bet, balance: ctx.balance - ctx.bet, lastWin: null };
    return { context, events: [{ type: 'placing', amount: ctx.bet, auto: ctx.auto, balance: context.balance }] };
}

export function refuse(ctx: FlightContext): Step {
    if (ctx.stake === null || ctx.cashedAt !== null) return { context: ctx, events: [] };
    const context = { ...ctx, balance: ctx.balance + ctx.stake, stake: null };
    return { context, events: [{ type: 'refunded', amount: ctx.stake, balance: context.balance }] };
}

/** Out now: asks the server (once). */
export function cashOut(ctx: FlightContext): Step {
    if (ctx.phase !== 'flying' || ctx.stake === null || ctx.cashedAt !== null || ctx.cashing) return { context: ctx, events: [] };
    return { context: { ...ctx, cashing: true }, events: [{ type: 'cashing' }] };
}

/** The server cashed this round's bet out at `m` (asked for, or the auto target): it pays. */
export function cashed(ctx: FlightContext, m: number): Step {
    if (ctx.stake === null || ctx.cashedAt !== null) return { context: ctx, events: [] };
    const win = payout(ctx.stake, m);
    const context = { ...ctx, cashedAt: m, cashing: false, balance: ctx.balance + win, lastWin: win };
    return { context, events: [{ type: 'cashed', multiplier: m, stake: ctx.stake, win, balance: context.balance }] };
}

export function late(ctx: FlightContext): Step {
    return { context: { ...ctx, cashing: false }, events: [] };
}

export function betStep(ctx: FlightContext, step: number): Step {
    const bet = stepBet(FLIGHT_BETS, ctx.bet, step);
    return bet === ctx.bet ? { context: ctx, events: [] } : { context: { ...ctx, bet }, events: [{ type: 'betChanged', bet }] };
}

export function autoStep(ctx: FlightContext, step: number): Step {
    const auto = stepBet(AUTO_CHOICES, ctx.auto, step);
    return auto === ctx.auto ? { context: ctx, events: [] } : { context: { ...ctx, auto }, events: [{ type: 'autoChanged', auto }] };
}

export function refill(ctx: FlightContext): Step {
    if (!broke(ctx)) return { context: ctx, events: [] };
    return { context: { ...ctx, balance: START_BALANCE, lastWin: null }, events: [{ type: 'refilled', balance: START_BALANCE }] };
}
