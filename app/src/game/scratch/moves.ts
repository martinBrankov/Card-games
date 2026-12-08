/** „Скратч“ as pure steps: buying a ticket and its pay once it is open. */
import { CASINO_BETS, START_BALANCE, startBalance, stepBet } from '../casino-kit/bank';
import { CELLS, SYMBOLS, prizeOf, winnerOf, winningCells } from './rules';
import type { ScratchContext, ScratchEmitted } from './types';

export interface Step {
    context: ScratchContext;
    events: ScratchEmitted[];
}

export interface ScratchInput {
    balance?: number;
    bet?: number;
}

export function createContext(input: ScratchInput = {}): ScratchContext {
    return { balance: startBalance(input.balance, CASINO_BETS[0]), bet: CASINO_BETS.includes(input.bet ?? -1) ? (input.bet as number) : CASINO_BETS[0], ticket: null, lastWin: null, tickets: 0 };
}

export function broke(ctx: ScratchContext): boolean {
    return ctx.balance < CASINO_BETS[0];
}

/** A ticket (printed by the game) for the bet. */
export function buy(ctx: ScratchContext, ticket: number[]): Step {
    if (ctx.balance < ctx.bet) return { context: ctx, events: [{ type: 'denied', reason: 'balance' }] };
    const cells = ticket.slice(0, CELLS).map((s) => Math.max(0, Math.min(SYMBOLS.length - 1, Math.floor(s))));
    const context = { ...ctx, balance: ctx.balance - ctx.bet, ticket: cells, tickets: ctx.tickets + 1 };
    return { context, events: [{ type: 'bought', ticket: cells, bet: ctx.bet, balance: context.balance }] };
}

/** The ticket is open: three of a kind pay the ticket × the symbol's prize. */
export function settle(ctx: ScratchContext): Step {
    const ticket = ctx.ticket ?? [];
    const multiplier = prizeOf(ticket);
    const win = ctx.bet * multiplier;
    const context = { ...ctx, balance: ctx.balance + win, lastWin: win };
    const events: ScratchEmitted[] = [{ type: 'paid', symbol: winnerOf(ticket), multiplier, win, cells: winningCells(ticket), balance: context.balance }];
    if (broke(context)) events.push({ type: 'broke' });
    return { context, events };
}

export function betStep(ctx: ScratchContext, step: number): Step {
    const bet = stepBet(CASINO_BETS, ctx.bet, step);
    return bet === ctx.bet ? { context: ctx, events: [] } : { context: { ...ctx, bet }, events: [{ type: 'betChanged', bet }] };
}

export function refill(ctx: ScratchContext): Step {
    if (!broke(ctx)) return { context: ctx, events: [] };
    return { context: { ...ctx, balance: START_BALANCE, lastWin: null }, events: [{ type: 'refilled', balance: START_BALANCE }] };
}
