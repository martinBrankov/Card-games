/** „Карибски покер“ as pure steps: the bank, the ante, a deal, raise or fold and the settlement. */
import type { CardData } from '../../components';
import { CASINO_BETS, START_BALANCE, startBalance, stepBet } from '../casino-kit/bank';
import { settle } from './rules';
import type { CaribbeanContext, CaribbeanEmitted } from './types';

export interface Step {
    context: CaribbeanContext;
    events: CaribbeanEmitted[];
}

export interface CaribbeanInput {
    balance?: number;
    ante?: number;
}

export function createContext(input: CaribbeanInput = {}): CaribbeanContext {
    return { balance: startBalance(input.balance, CASINO_BETS[0] * 3), ante: CASINO_BETS.includes(input.ante ?? -1) ? (input.ante as number) : CASINO_BETS[0], player: [], dealer: [], last: null, rounds: 0 };
}

/** A round needs the ante and the possible raise (three antes). */
export const canPlay = (ctx: CaribbeanContext) => ctx.balance >= ctx.ante * 3;
export const broke = (ctx: CaribbeanContext) => ctx.balance < CASINO_BETS[0] * 3;

/** The ante leaves the bank; five cards each from the (shuffled, from the game) deck, alternately. */
export function deal(ctx: CaribbeanContext, deck: readonly CardData[]): Step {
    if (!canPlay(ctx)) return { context: ctx, events: [{ type: 'denied' }] };
    const cards = [...deck];
    const player: CardData[] = [];
    const dealer: CardData[] = [];
    for (let i = 0; i < 5; i++) {
        player.push(cards.pop()!);
        dealer.push(cards.pop()!);
    }
    const context = { ...ctx, balance: ctx.balance - ctx.ante, player, dealer, last: null, rounds: ctx.rounds + 1 };
    return { context, events: [{ type: 'dealt', player, dealer, balance: context.balance }] };
}

/** Raise (the raise leaves the bank) or fold; the dealer's cards are shown and the round is settled. */
export function decide(ctx: CaribbeanContext, raised: boolean): Step {
    const paid = raised ? ctx.ante * 2 : 0;
    const settlement = settle(ctx.player, ctx.dealer, ctx.ante, raised);
    const balance = ctx.balance - paid + settlement.returned;
    const context = { ...ctx, balance, last: settlement };
    const events: CaribbeanEmitted[] = [{ type: 'settled', settlement, raised, balance, ante: ctx.ante }];
    if (broke(context)) events.push({ type: 'broke' });
    return { context, events };
}

export function betStep(ctx: CaribbeanContext, step: number): Step {
    const ante = stepBet(CASINO_BETS, ctx.ante, step);
    return ante === ctx.ante ? { context: ctx, events: [] } : { context: { ...ctx, ante }, events: [{ type: 'betChanged', ante }] };
}

export function refill(ctx: CaribbeanContext): Step {
    if (!broke(ctx)) return { context: ctx, events: [] };
    return { context: { ...ctx, balance: START_BALANCE, last: null }, events: [{ type: 'refilled', balance: START_BALANCE }] };
}
