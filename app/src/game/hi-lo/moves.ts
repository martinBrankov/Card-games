/** „По-висока / по-ниска“ as pure steps: the bank, the bet, a run of guesses and taking the pot. */
import type { CardData } from '../../components';
import { CASINO_BETS, START_BALANCE, startBalance, stepBet } from '../casino-kit/bank';
import { judge, multiplier, type Direction } from './rules';
import type { HiLoContext, HiLoEmitted } from './types';

export interface Step {
    context: HiLoContext;
    events: HiLoEmitted[];
}

export interface HiLoInput {
    balance?: number;
    bet?: number;
}

export function createContext(input: HiLoInput = {}): HiLoContext {
    return { balance: startBalance(input.balance, CASINO_BETS[0]), bet: CASINO_BETS.includes(input.bet ?? -1) ? (input.bet as number) : CASINO_BETS[0], card: null, pot: 0, streak: 0, history: [], best: 0 };
}

export const broke = (ctx: HiLoContext) => ctx.balance < CASINO_BETS[0] && ctx.pot === 0;

/** A run: the bet becomes the pot, the first card (random, from the game) goes up. */
export function start(ctx: HiLoContext, card: CardData): Step {
    if (ctx.balance < ctx.bet) return { context: ctx, events: [{ type: 'denied' }] };
    const context = { ...ctx, balance: ctx.balance - ctx.bet, card, pot: ctx.bet, streak: 0, history: [card] };
    return { context, events: [{ type: 'started', card, pot: ctx.bet, balance: context.balance }] };
}

/** A guess on the next card: right multiplies the pot, equal keeps it, wrong loses it. */
export function guess(ctx: HiLoContext, dir: Direction, next: CardData): Step {
    if (!ctx.card || !ctx.pot || !multiplier(ctx.card, dir)) return { context: ctx, events: [] };
    const outcome = judge(ctx.card, next, dir);
    const pot = outcome === 'right' ? Math.round(ctx.pot * multiplier(ctx.card, dir)) : outcome === 'equal' ? ctx.pot : 0;
    const streak = outcome === 'right' ? ctx.streak + 1 : ctx.streak;
    const history = [...ctx.history, next].slice(-8);
    const context = { ...ctx, card: next, pot, streak, history, best: Math.max(ctx.best, streak) };
    const events: HiLoEmitted[] = [{ type: 'guessed', dir, next, outcome, pot, streak }];
    if (outcome === 'wrong' && broke(context)) events.push({ type: 'broke' });
    return { context, events };
}

/** Take the pot into the bank. */
export function cash(ctx: HiLoContext): Step {
    if (!ctx.pot) return { context: ctx, events: [] };
    const balance = ctx.balance + ctx.pot;
    return { context: { ...ctx, balance, pot: 0 }, events: [{ type: 'cashed', pot: ctx.pot, balance, streak: ctx.streak }] };
}

export function betStep(ctx: HiLoContext, step: number): Step {
    const bet = stepBet(CASINO_BETS, ctx.bet, step);
    return bet === ctx.bet ? { context: ctx, events: [] } : { context: { ...ctx, bet }, events: [{ type: 'betChanged', bet }] };
}

export function refill(ctx: HiLoContext): Step {
    if (!broke(ctx)) return { context: ctx, events: [] };
    return { context: { ...ctx, balance: START_BALANCE }, events: [{ type: 'refilled', balance: START_BALANCE }] };
}
