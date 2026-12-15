/** „Полет“ as pure steps on the player's side: the bank, the bet of a round, the cash-out. The room is the server's. */
import { START_BALANCE, startBalance, stepBet } from '../casino-kit/bank';
import { AUTO_CHOICES, FLIGHT_BETS, MAX_PLANES, validSlot, payout } from './rules';
import type { FlightPhaseName } from './server/protocol';
import type { FlightContext, FlightEmitted, PlaneBet } from './types';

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
        planes: Array(MAX_PLANES).fill(null),
        lastWin: null,
    };
}

function active(plane: PlaneBet | null): plane is PlaneBet {
    return plane !== null && plane.cashedAt === null && plane.crashedAt === null;
}

function update(ctx: FlightContext, slot: number, plane: PlaneBet | null): FlightContext {
    const planes = ctx.planes.slice();
    planes[slot] = plane;
    return { ...ctx, planes };
}

export function broke(ctx: FlightContext): boolean {
    return ctx.balance < FLIGHT_BETS[0] && !ctx.planes.some(active);
}

export function round(ctx: FlightContext, round: number, phase: FlightPhaseName): Step {
    if (round === ctx.round && phase === ctx.phase) return { context: ctx, events: [] };
    const events: FlightEmitted[] = [];
    let context: FlightContext = { ...ctx, round, phase };
    if (round !== ctx.round) context = { ...context, planes: Array(MAX_PLANES).fill(null), lastWin: null };
    if (phase === 'crashed') {
        for (let slot = 0; slot < MAX_PLANES; slot++) {
            const step = fell(context, slot, round, 1);
            context = step.context;
            events.push(...step.events);
        }
    }
    return { context, events };
}

export function place(ctx: FlightContext, slot = 0): Step {
    if (ctx.phase !== 'betting') return { context: ctx, events: [{ type: 'denied', reason: 'phase' }] };
    if (!validSlot(slot) || ctx.planes[slot]) return { context: ctx, events: [{ type: 'denied', reason: 'placed' }] };
    if (ctx.balance < ctx.bet) return { context: ctx, events: [{ type: 'denied', reason: 'balance' }] };
    const context = update(ctx, slot, { stake: ctx.bet, auto: ctx.auto, cashedAt: null, crashedAt: null, cashing: false });
    context.balance -= ctx.bet;
    return { context, events: [{ type: 'placing', round: ctx.round, slot, amount: ctx.bet, auto: ctx.auto, balance: context.balance }] };
}

export function refuse(ctx: FlightContext, slot = 0, round = ctx.round): Step {
    const plane = ctx.planes[slot];
    if (round !== ctx.round || !validSlot(slot) || !active(plane)) return { context: ctx, events: [] };
    const context = update(ctx, slot, null);
    context.balance += plane.stake;
    return { context, events: [{ type: 'refunded', slot, round, amount: plane.stake, balance: context.balance }] };
}

export function cashOut(ctx: FlightContext, slot = 0): Step {
    const plane = ctx.planes[slot];
    if (ctx.phase !== 'flying' || !validSlot(slot) || !active(plane) || plane.cashing) return { context: ctx, events: [] };
    return { context: update(ctx, slot, { ...plane, cashing: true }), events: [{ type: 'cashing', slot, round: ctx.round }] };
}

export function cashed(ctx: FlightContext, m: number, slot = 0, round = ctx.round): Step {
    const plane = ctx.planes[slot];
    if (round !== ctx.round || !validSlot(slot) || !active(plane) || !Number.isFinite(m) || m < 1) return { context: ctx, events: [] };
    const win = payout(plane.stake, m);
    const context = update(ctx, slot, { ...plane, cashedAt: m, cashing: false });
    context.balance += win;
    context.lastWin = (ctx.lastWin ?? 0) + win;
    return { context, events: [{ type: 'cashed', slot, round, multiplier: m, stake: plane.stake, win, balance: context.balance }] };
}

export function fell(ctx: FlightContext, slot: number, round: number, multiplier: number): Step {
    const plane = ctx.planes[slot];
    if (round !== ctx.round || !validSlot(slot) || !active(plane)) return { context: ctx, events: [] };
    const context = update(ctx, slot, { ...plane, crashedAt: multiplier, cashing: false });
    const events: FlightEmitted[] = [{ type: 'lost', slot, round, stake: plane.stake }];
    if (broke(context)) events.push({ type: 'broke' });
    return { context, events };
}

export function late(ctx: FlightContext, slot = 0, round = ctx.round): Step {
    const plane = ctx.planes[slot];
    return { context: round === ctx.round && plane?.cashing ? update(ctx, slot, { ...plane, cashing: false }) : ctx, events: [] };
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
