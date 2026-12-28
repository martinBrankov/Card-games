import type { CardData } from '../../components';
import { chooseCard, chooseDiscards, chooseGift, chooseTrump } from './bot';
import { DEFAULT_RULES, SEATS, exchangesFor, has, highestOf, legalCards, newDeck, nextSeat, quotasFor, sameCard, winningPlay, without, type Seat, type ThreeFiveEightRules, type Trump } from './rules';
import type { DealStep, ThreeFiveEightContext, ThreeFiveEightEmitted } from './types';

/**
 * Every change to a 3-5-8 game as a pure function: context in → next context + announcements out.
 * The state machine decides WHEN they happen; these decide WHAT happens.
 */
export interface Step {
    context: ThreeFiveEightContext;
    events: ThreeFiveEightEmitted[];
}

export interface ThreeFiveEightInput {
    rules?: Partial<ThreeFiveEightRules>;
    /** Makes a shuffled 52-card deck. Tests pass a stacked one. */
    shuffle?: () => CardData[];
}

const perSeat = <T>(make: (seat: Seat) => T): Record<Seat, T> => ({ south: make('south'), east: make('east'), west: make('west') });

export function createContext(input: ThreeFiveEightInput = {}): ThreeFiveEightContext {
    const rules = { ...DEFAULT_RULES, ...input.rules };
    return {
        rules,
        shuffle: input.shuffle ?? (() => newDeck()),
        round: 0,
        // the first deal moves the deal on: the player deals first
        dealer: 'west',
        quotas: perSeat(() => 0),
        hands: perSeat(() => []),
        kitty: [],
        dealQueue: [],
        exchanges: [],
        lastSwap: null,
        awaitingConfirm: false,
        last: null,
        trump: undefined,
        turn: 'south',
        trick: [],
        tricks: perSeat(() => 0),
        lastTrickWinner: null,
        scores: perSeat(() => 0),
        result: null,
    };
}

export function resetMatch(ctx: ThreeFiveEightContext): ThreeFiveEightContext {
    return { ...createContext({ rules: ctx.rules, shuffle: ctx.shuffle }) };
}

// ---------------------------------------------------------------- deal

/** New deal: the deal moves on, quotas follow it, 16 cards each and 4 in the kitty (shown card by card). */
export function startHand(ctx: ThreeFiveEightContext): Step {
    const dealer = nextSeat(ctx.dealer);
    const quotas = quotasFor(dealer, ctx.rules);
    const deck = ctx.shuffle();
    const hands = perSeat<CardData[]>(() => []);
    const kitty: CardData[] = [];
    const queue: DealStep[] = [];
    const order = [nextSeat(dealer), nextSeat(dealer, 2), dealer];
    let i = 0;
    for (let n = 0; i < deck.length - ctx.rules.kitty; n++) {
        const to = order[n % 3];
        hands[to].push(deck[i]);
        queue.push({ to, card: deck[i++] });
    }
    while (i < deck.length) {
        kitty.push(deck[i]);
        queue.push({ to: 'kitty', card: deck[i++] });
    }
    const round = ctx.round + 1;
    return {
        context: { ...ctx, round, dealer, quotas, hands, kitty, dealQueue: queue, exchanges: exchangesFor(ctx.last), lastSwap: null, trump: undefined, trick: [], tricks: perSeat(() => 0), lastTrickWinner: null, result: null, turn: nextSeat(dealer) },
        events: [{ type: 'shuffled', dealer, quotas, round }],
    };
}

/** Show the next dealt card. */
export function dealNext(ctx: ThreeFiveEightContext): Step {
    const [next, ...rest] = ctx.dealQueue;
    if (!next) return { context: ctx, events: [] };
    return { context: { ...ctx, dealQueue: rest }, events: [{ type: 'cardDealt', to: next.to, card: next.card }] };
}

// ---------------------------------------------------------------- exchange

/** Who gives now (the first pending exchange), or null. */
export function giver(ctx: ThreeFiveEightContext): Seat | null {
    return ctx.exchanges[0]?.from ?? null;
}

/** The giver hands `card` over; the taker returns the highest card of that suit (maybe the same one). */
export function give(ctx: ThreeFiveEightContext, card: CardData, to?: Seat): Step {
    const from = giver(ctx);
    const index = to === undefined ? 0 : ctx.exchanges.findIndex((e) => e.from === from && e.to === to);
    const exchange = ctx.exchanges[index];
    if (!exchange || !has(ctx.hands[exchange.from], card)) return { context: ctx, events: [] };
    const rest = ctx.exchanges.filter((_, i) => i !== index);
    const takerHand = [...ctx.hands[exchange.to], card];
    const returned = highestOf(takerHand, card.suit)!;
    const hands = {
        ...ctx.hands,
        [exchange.from]: [...without(ctx.hands[exchange.from], card), returned],
        [exchange.to]: without(takerHand, returned),
    };
    const swap = { from: exchange.from, to: exchange.to, given: card, returned };
    const awaitingConfirm = Boolean(ctx.rules.everybodyConfirms) || swap.from === 'south' || swap.to === 'south';
    return { context: { ...ctx, hands, exchanges: rest, lastSwap: swap, awaitingConfirm }, events: [{ type: 'swapped', swap }] };
}

/** The player saw the swap (the cards sit above the hand until then). */
export function confirmSwap(ctx: ThreeFiveEightContext): ThreeFiveEightContext {
    return { ...ctx, awaitingConfirm: false };
}

export function botGives(ctx: ThreeFiveEightContext): Step {
    const from = giver(ctx);
    return from ? give(ctx, chooseGift(ctx.hands[from])) : { context: ctx, events: [] };
}

// ---------------------------------------------------------------- trump and kitty

export function chooseTrumpStep(ctx: ThreeFiveEightContext, trump: Trump): Step {
    return { context: { ...ctx, trump }, events: [{ type: 'trumpChosen', seat: ctx.dealer, trump }] };
}

export function botChoosesTrump(ctx: ThreeFiveEightContext): Step {
    return chooseTrumpStep(ctx, chooseTrump(ctx.hands[ctx.dealer]));
}

/** The dealer takes the kitty into the hand. */
export function takeKitty(ctx: ThreeFiveEightContext): Step {
    const seat = ctx.dealer;
    return { context: { ...ctx, hands: { ...ctx.hands, [seat]: [...ctx.hands[seat], ...ctx.kitty] }, kitty: [] }, events: [{ type: 'kittyTaken', seat, cards: ctx.kitty }] };
}

/** Exactly `kitty` cards of the dealer's hand. */
export function canDiscard(ctx: ThreeFiveEightContext, cards: readonly CardData[]): boolean {
    const hand = ctx.hands[ctx.dealer];
    const distinct = cards.filter((c, i) => cards.findIndex((d) => sameCard(c, d)) === i);
    return distinct.length === ctx.rules.kitty && distinct.every((c) => has(hand, c));
}

export function discard(ctx: ThreeFiveEightContext, cards: readonly CardData[]): Step {
    if (!canDiscard(ctx, cards)) return { context: ctx, events: [] };
    const seat = ctx.dealer;
    const hand = cards.reduce<CardData[]>((h, c) => without(h, c), ctx.hands[seat]);
    return { context: { ...ctx, hands: { ...ctx.hands, [seat]: hand } }, events: [{ type: 'discarded', seat, cards: [...cards] }] };
}

export function botDiscards(ctx: ThreeFiveEightContext): Step {
    return discard(ctx, chooseDiscards(ctx.hands[ctx.dealer], ctx.trump ?? null, ctx.rules.kitty));
}

// ---------------------------------------------------------------- play

export function playableCards(ctx: ThreeFiveEightContext, seat: Seat): CardData[] {
    return ctx.turn === seat ? legalCards(ctx.hands[seat], ctx.trick) : [];
}

export function canPlay(ctx: ThreeFiveEightContext, seat: Seat, card: CardData): boolean {
    return playableCards(ctx, seat).some((c) => sameCard(c, card));
}

export function playCard(ctx: ThreeFiveEightContext, seat: Seat, card: CardData): Step {
    if (!canPlay(ctx, seat, card)) return { context: ctx, events: [] };
    const trick = [...ctx.trick, { seat, card }];
    const hands = { ...ctx.hands, [seat]: without(ctx.hands[seat], card) };
    return { context: { ...ctx, hands, trick, turn: nextSeat(seat) }, events: [{ type: 'cardPlayed', seat, card }] };
}

export function botPlays(ctx: ThreeFiveEightContext): Step {
    const seat = ctx.turn;
    return playCard(ctx, seat, chooseCard(ctx.hands[seat], ctx.trick, ctx.trump ?? null));
}

export function trickComplete(ctx: ThreeFiveEightContext): boolean {
    return ctx.trick.length === SEATS.length;
}

/** The winner takes the trick and leads next. */
export function takeTrick(ctx: ThreeFiveEightContext): Step {
    const winner = winningPlay(ctx.trick, ctx.trump ?? null).seat;
    const cards = ctx.trick.map((p) => p.card);
    return {
        context: { ...ctx, trick: [], turn: winner, lastTrickWinner: winner, tricks: { ...ctx.tricks, [winner]: ctx.tricks[winner] + 1 } },
        events: [{ type: 'trickTaken', winner, cards }],
    };
}

export function handsEmpty(ctx: ThreeFiveEightContext): boolean {
    return SEATS.every((s) => ctx.hands[s].length === 0);
}

// ---------------------------------------------------------------- score

/** Tricks minus quota for each player; added to the game score. */
export function finishHand(ctx: ThreeFiveEightContext): Step {
    const result = perSeat((s) => ctx.tricks[s] - ctx.quotas[s]);
    const scores = perSeat((s) => ctx.scores[s] + result[s]);
    return { context: { ...ctx, result, scores, last: result }, events: [{ type: 'handEnded', result, scores }] };
}

export function matchOver(ctx: ThreeFiveEightContext): boolean {
    return ctx.round >= ctx.rules.rounds;
}

/** The player(s) with the highest score. */
export function matchWinners(ctx: ThreeFiveEightContext): Seat[] {
    const best = Math.max(...SEATS.map((s) => ctx.scores[s]));
    return SEATS.filter((s) => ctx.scores[s] === best);
}

export function announceMatch(ctx: ThreeFiveEightContext): Step {
    return { context: ctx, events: [{ type: 'matchEnded', winners: matchWinners(ctx), scores: ctx.scores }] };
}

export function clearTable(ctx: ThreeFiveEightContext): Step {
    return { context: { ...ctx, hands: perSeat(() => []), kitty: [], trick: [], dealQueue: [], trump: undefined }, events: [{ type: 'tableCleared' }] };
}
