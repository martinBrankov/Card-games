import type { CardData } from '../../components';
import { shuffle as shuffleCards } from '../../components';
import { chooseDiscard, takesDiscard } from './bot';
import { DEFAULT_RULES, SEATS, deadwood, fullDeck, other, same, settleKnock, type RummyRules, type Seat } from './rules';
import type { RummyContext, RummyEmitted } from './types';

/** The rules of a game of „Руми“ as pure functions: each returns a `Step` (new context + what to announce). */

export interface Step {
    context: RummyContext;
    events: RummyEmitted[];
}

export interface RummyInput {
    rules?: Partial<RummyRules>;
    shuffle?: () => CardData[];
}

/** The dealer before the first hand: the deal changes every hand, so you play first. */
const FIRST_DEALER: Seat = 'you';

export function createContext(input: RummyInput = {}): RummyContext {
    return {
        rules: { ...DEFAULT_RULES, ...input.rules },
        shuffle: input.shuffle ?? (() => shuffleCards(fullDeck())),
        handNumber: 0,
        dealer: FIRST_DEALER,
        hands: { you: [], georgi: [] },
        stock: [],
        discard: [],
        turn: 'you',
        step: 'draw',
        taken: null,
        totals: { you: 0, georgi: 0 },
        result: null,
        void: false,
        winner: null,
    };
}

export function resetGame(ctx: RummyContext): Step {
    return { context: { ...ctx, handNumber: 0, dealer: FIRST_DEALER, totals: { you: 0, georgi: 0 }, result: null, winner: null }, events: [{ type: 'newGame' }] };
}

/** A new hand: the deal changes, ten cards each, one card face up starts the discard pile; the other seat plays first. */
export function startHand(ctx: RummyContext): Step {
    const dealer = other(ctx.dealer);
    const deck = [...ctx.shuffle()];
    const hands: Record<Seat, CardData[]> = { you: [], georgi: [] };
    for (let i = 0; i < ctx.rules.handSize; i++) for (const seat of SEATS) hands[seat].push(deck.pop()!);
    const top = deck.pop()!;
    const next: RummyContext = { ...ctx, handNumber: ctx.handNumber + 1, dealer, hands, stock: deck, discard: [top], turn: other(dealer), step: 'draw', taken: null, result: null, void: false };
    return { context: next, events: [{ type: 'dealt', hands, top, stock: deck.length, handNumber: next.handNumber }] };
}

/** The seat on turn takes the stock's top card or the discard pile's. */
export function draw(ctx: RummyContext, seat: Seat, from: 'stock' | 'discard'): Step | null {
    if (seat !== ctx.turn || ctx.step !== 'draw') return null;
    const pile = from === 'stock' ? ctx.stock : ctx.discard;
    if (!pile.length) return null;
    const card = pile[pile.length - 1];
    const rest = pile.slice(0, -1);
    const next: RummyContext = {
        ...ctx,
        stock: from === 'stock' ? rest : ctx.stock,
        discard: from === 'discard' ? rest : ctx.discard,
        hands: { ...ctx.hands, [seat]: [...ctx.hands[seat], card] },
        step: 'discard',
        taken: from === 'discard' ? card : null,
    };
    return { context: next, events: [{ type: 'drew', seat, from, card }] };
}

/** May `seat` throw `card` now (not the card it just took from the discard pile)? */
export function canDiscard(ctx: RummyContext, seat: Seat, card: CardData): boolean {
    return seat === ctx.turn && ctx.step === 'discard' && ctx.hands[seat].some((c) => same(c, card)) && !(ctx.taken && same(ctx.taken, card));
}

/** May `seat` knock with `card` (its deadwood without it within the limit)? */
export function canKnock(ctx: RummyContext, seat: Seat, card: CardData): boolean {
    return canDiscard(ctx, seat, card) && deadwood(ctx.hands[seat].filter((c) => !same(c, card))) <= ctx.rules.knockLimit;
}

/** `seat` throws `card`; the turn passes – or the hand is a draw when the stock is down to its floor. */
export function discard(ctx: RummyContext, seat: Seat, card: CardData): Step | null {
    if (!canDiscard(ctx, seat, card)) return null;
    const hands = { ...ctx.hands, [seat]: ctx.hands[seat].filter((c) => !same(c, card)) };
    const next: RummyContext = { ...ctx, hands, discard: [...ctx.discard, card], turn: other(seat), step: 'draw', taken: null };
    const events: RummyEmitted[] = [{ type: 'discarded', seat, card }];
    if (next.stock.length <= ctx.rules.stockFloor) {
        events.push({ type: 'handVoid' });
        return { context: { ...next, void: true }, events };
    }
    return { context: next, events };
}

/** `seat` knocks, throwing `card` face down: the hands are shown, the defender lays off, the points are counted. */
export function knock(ctx: RummyContext, seat: Seat, card: CardData): Step | null {
    if (!canKnock(ctx, seat, card)) return null;
    const hands = { ...ctx.hands, [seat]: ctx.hands[seat].filter((c) => !same(c, card)) };
    const result = settleKnock(seat, hands[seat], hands[other(seat)], ctx.rules);
    const totals = { ...ctx.totals, [result.winner]: ctx.totals[result.winner] + result.points };
    const winner = SEATS.find((s) => totals[s] >= ctx.rules.target) ?? null;
    const events: RummyEmitted[] = [{ type: 'knocked', seat }, { type: 'handScored', result, hands, totals }];
    if (winner) events.push({ type: 'gameOver', winner, totals });
    return { context: { ...ctx, hands, discard: [...ctx.discard, card], totals, result, winner, taken: null }, events };
}

/** Георги's turn step: he draws (the discard pile's card when it helps), or throws / knocks. */
export function botStep(ctx: RummyContext): Step | null {
    const seat = ctx.turn;
    if (ctx.step === 'draw') return draw(ctx, seat, takesDiscard(ctx.hands[seat], ctx.discard[ctx.discard.length - 1]) ? 'discard' : 'stock');
    const { card, knock: wantsKnock } = chooseDiscard(ctx.hands[seat], ctx.rules.knockLimit, ctx.taken);
    return wantsKnock && canKnock(ctx, seat, card) ? knock(ctx, seat, card) : discard(ctx, seat, card);
}
