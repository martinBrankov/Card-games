/** „Видео покер“ as pure steps: the bank, the bet, a deal, the draw and its pay. */
import type { CardData } from '../../components';
import { CASINO_BETS, START_BALANCE, startBalance, stepBet } from '../casino-kit/bank';
import { evaluate, payOf } from './rules';
import type { VideoPokerContext, VideoPokerEmitted } from './types';

export interface Step {
    context: VideoPokerContext;
    events: VideoPokerEmitted[];
}

export interface VideoPokerInput {
    balance?: number;
    bet?: number;
}

export function createContext(input: VideoPokerInput = {}): VideoPokerContext {
    return { balance: startBalance(input.balance, CASINO_BETS[0]), bet: CASINO_BETS.includes(input.bet ?? -1) ? (input.bet as number) : CASINO_BETS[0], deck: [], hand: [], kind: 'nothing', lastWin: null, hands: 0 };
}

export const broke = (ctx: VideoPokerContext) => ctx.balance < CASINO_BETS[0];

/** A deal: the bet leaves the bank, five cards from the (shuffled, from the game) deck – its end is the top. */
export function deal(ctx: VideoPokerContext, deck: readonly CardData[]): Step {
    if (ctx.balance < ctx.bet) return { context: ctx, events: [{ type: 'denied' }] };
    const cards = [...deck];
    const hand = [cards.pop()!, cards.pop()!, cards.pop()!, cards.pop()!, cards.pop()!];
    const context = { ...ctx, balance: ctx.balance - ctx.bet, deck: cards, hand, kind: evaluate(hand), lastWin: null, hands: ctx.hands + 1 };
    return { context, events: [{ type: 'dealt', hand, kind: context.kind, balance: context.balance }] };
}

/** The draw: the cards not held are replaced; the final hand pays the bet × its pay. */
export function draw(ctx: VideoPokerContext, held: readonly number[]): Step {
    const keep = new Set(held.filter((i) => Number.isInteger(i) && i >= 0 && i < ctx.hand.length));
    const deck = [...ctx.deck];
    const hand = ctx.hand.map((c, i) => (keep.has(i) ? c : deck.pop()!));
    const kind = evaluate(hand);
    const win = ctx.bet * payOf(kind);
    const context = { ...ctx, deck, hand, kind, balance: ctx.balance + win, lastWin: win };
    const events: VideoPokerEmitted[] = [{ type: 'drawn', hand, held: [...keep], kind, win, balance: context.balance }];
    if (broke(context)) events.push({ type: 'broke' });
    return { context, events };
}

export function betStep(ctx: VideoPokerContext, step: number): Step {
    const bet = stepBet(CASINO_BETS, ctx.bet, step);
    return bet === ctx.bet ? { context: ctx, events: [] } : { context: { ...ctx, bet }, events: [{ type: 'betChanged', bet }] };
}

export function refill(ctx: VideoPokerContext): Step {
    if (!broke(ctx)) return { context: ctx, events: [] };
    return { context: { ...ctx, balance: START_BALANCE, lastWin: null }, events: [{ type: 'refilled', balance: START_BALANCE }] };
}
