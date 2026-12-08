/** „Бинго“ as pure steps: the cards, a round (the race to the first bingo), its pay. */
import { CASINO_BETS, START_BALANCE, startBalance, stepBet } from '../casino-kit/bank';
import { firstBingo, prize, type BingoCard } from './rules';
import type { BingoContext, BingoEmitted } from './types';

export interface Step {
    context: BingoContext;
    events: BingoEmitted[];
}

export interface BingoInput {
    balance?: number;
    bet?: number;
    cards: BingoCard[];
}

export function createContext(input: BingoInput): BingoContext {
    return { balance: startBalance(input.balance, CASINO_BETS[0] * 2), bet: CASINO_BETS.includes(input.bet ?? -1) ? (input.bet as number) : CASINO_BETS[0], cards: input.cards, balls: [], bingo: null, lastWin: null, rounds: 0 };
}

export function stake(ctx: BingoContext): number {
    return ctx.bet * ctx.cards.length;
}

/** Out of chips: not even the smallest bet on every card. */
export function broke(ctx: BingoContext): boolean {
    return ctx.balance < CASINO_BETS[0] * ctx.cards.length;
}

/** New cards (the game deals them). */
export function deal(ctx: BingoContext, cards: BingoCard[]): Step {
    if (!cards.length) return { context: ctx, events: [] };
    return { context: { ...ctx, cards, balls: [], bingo: null }, events: [{ type: 'dealt', cards }] };
}

/** A round: the cards are paid for; the balls (from the game) decide the first bingo. */
export function play(ctx: BingoContext, balls: number[]): Step {
    const cost = stake(ctx);
    if (ctx.balance < cost) return { context: ctx, events: [{ type: 'denied', reason: 'balance' }] };
    const found = firstBingo(ctx.cards, balls);
    const bingo = found ? { count: found.count, winners: found.winners.map((w) => ({ card: w.card, lines: w.lines.map((l) => [...l]) })) } : null;
    const shown = balls.slice(0, found ? found.count : balls.length);
    const context = { ...ctx, balance: ctx.balance - cost, balls: shown, bingo, rounds: ctx.rounds + 1 };
    return { context, events: [{ type: 'played', balls: shown, bingo, stake: cost, balance: context.balance }] };
}

/** The balls are shown: every winning card pays its bet × the prize of that ball. */
export function settle(ctx: BingoContext): Step {
    const count = ctx.bingo?.count ?? null;
    const winners = ctx.bingo?.winners.length ?? 0;
    const multiplier = count === null ? 0 : prize(ctx.cards.length, count);
    const win = Math.round(ctx.bet * multiplier * winners);
    const context = { ...ctx, balance: ctx.balance + win, lastWin: win };
    const events: BingoEmitted[] = [{ type: 'paid', count, multiplier, winners, win, balance: context.balance }];
    if (broke(context)) events.push({ type: 'broke' });
    return { context, events };
}

export function betStep(ctx: BingoContext, step: number): Step {
    const bet = stepBet(CASINO_BETS, ctx.bet, step);
    return bet === ctx.bet ? { context: ctx, events: [] } : { context: { ...ctx, bet }, events: [{ type: 'betChanged', bet }] };
}

export function refill(ctx: BingoContext): Step {
    if (!broke(ctx)) return { context: ctx, events: [] };
    return { context: { ...ctx, balance: START_BALANCE, lastWin: null }, events: [{ type: 'refilled', balance: START_BALANCE }] };
}
