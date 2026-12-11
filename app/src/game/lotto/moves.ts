/** „Лото 6 от 49“ as pure steps: the ticket, a draw of 6 + the bonus, its prize. */
import { CASINO_BETS, START_BALANCE, startBalance, stepBet } from '../casino-kit/bank';
import { DRAWN, NUMBERS, PAYS, PICKS, hitsOf, prizeOf } from './rules';
import type { LottoContext, LottoEmitted } from './types';

export interface Step {
    context: LottoContext;
    events: LottoEmitted[];
}

export interface LottoInput {
    balance?: number;
    bet?: number;
    picks?: number[];
}

const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= NUMBERS;

export function createContext(input: LottoInput = {}): LottoContext {
    const picks = [...new Set((input.picks ?? []).filter(valid))].slice(0, PICKS);
    const bet = CASINO_BETS.includes(input.bet ?? -1) ? (input.bet as number) : CASINO_BETS[0];
    return { balance: startBalance(input.balance, CASINO_BETS[0]), bet, picks, drawn: [], bonus: null, lastWin: null, rounds: 0 };
}

export function broke(ctx: LottoContext): boolean {
    return ctx.balance < CASINO_BETS[0];
}

/** A number on or off the ticket (the last draw goes off the board). */
export function toggle(ctx: LottoContext, n: number): Step {
    if (!valid(n)) return { context: ctx, events: [] };
    const on = ctx.picks.includes(n);
    if (!on && ctx.picks.length >= PICKS) return { context: ctx, events: [{ type: 'denied', reason: 'full' }] };
    const picks = on ? ctx.picks.filter((p) => p !== n) : [...ctx.picks, n];
    return { context: { ...ctx, picks, drawn: [], bonus: null }, events: [{ type: 'picked', picks }] };
}

/** Random numbers fill the ticket up to 6 (the game rolls them; the picks already on stay). */
export function quick(ctx: LottoContext, numbers: number[]): Step {
    const picks = [...new Set([...ctx.picks, ...numbers.filter(valid)])].slice(0, PICKS);
    if (picks.length === ctx.picks.length) return { context: ctx, events: [] };
    return { context: { ...ctx, picks, drawn: [], bonus: null }, events: [{ type: 'picked', picks }] };
}

export function clearPicks(ctx: LottoContext): Step {
    return { context: { ...ctx, picks: [], drawn: [], bonus: null }, events: [{ type: 'picked', picks: [] }] };
}

/** A draw: the bet leaves the bank, the 6 balls and the bonus (drawn by the game) are set. */
export function play(ctx: LottoContext, drawn: number[]): Step {
    if (ctx.picks.length < PICKS) return { context: ctx, events: [{ type: 'denied', reason: 'notSix' }] };
    if (ctx.balance < ctx.bet) return { context: ctx, events: [{ type: 'denied', reason: 'balance' }] };
    const balls = [...new Set(drawn.filter(valid))];
    if (balls.length < DRAWN + 1) return { context: ctx, events: [] };
    const context = { ...ctx, balance: ctx.balance - ctx.bet, drawn: balls.slice(0, DRAWN), bonus: balls[DRAWN], rounds: ctx.rounds + 1 };
    return { context, events: [{ type: 'played', picks: ctx.picks, drawn: context.drawn, bonus: balls[DRAWN], bet: ctx.bet, balance: context.balance }] };
}

/** The balls are all shown: the prize of the hits. */
export function settle(ctx: LottoContext): Step {
    const hits = hitsOf(ctx.picks, ctx.drawn);
    const bonusHit = ctx.bonus !== null && ctx.picks.includes(ctx.bonus);
    const prize = prizeOf(hits.length, bonusHit);
    const win = prize ? ctx.bet * PAYS[prize] : 0;
    const context = { ...ctx, balance: ctx.balance + win, lastWin: win };
    const events: LottoEmitted[] = [{ type: 'paid', hits, bonusHit, prize, win, balance: context.balance }];
    if (broke(context)) events.push({ type: 'broke' });
    return { context, events };
}

export function betStep(ctx: LottoContext, step: number): Step {
    const bet = stepBet(CASINO_BETS, ctx.bet, step);
    return bet === ctx.bet ? { context: ctx, events: [] } : { context: { ...ctx, bet }, events: [{ type: 'betChanged', bet }] };
}

export function refill(ctx: LottoContext): Step {
    if (!broke(ctx)) return { context: ctx, events: [] };
    return { context: { ...ctx, balance: START_BALANCE, lastWin: null }, events: [{ type: 'refilled', balance: START_BALANCE }] };
}
