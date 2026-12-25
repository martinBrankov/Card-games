import { DECK_RANKS, deckCards, shuffle, type CardData, type Rank, type Suit } from '../../components';

/**
 * 3-5-8 for three: you and two bots, 52 cards, ace high. Pure card math, no state.
 * Play goes counter-clockwise: south → east → west.
 */
export type Seat = 'south' | 'east' | 'west';
export const SEATS: readonly Seat[] = ['south', 'east', 'west'];

/** Low → high (ace high). */
export const RANKS_LOW_HIGH: readonly Rank[] = DECK_RANKS.full;

/** The trump suit, or null for no trumps. */
export type Trump = Suit | null;

export interface Play {
    seat: Seat;
    card: CardData;
}

export interface ThreeFiveEightRules {
    /** Tricks the dealer, the next player and the third must take. */
    quotas: readonly [number, number, number];
    /** Cards in the kitty (the dealer takes them and lays down as many). */
    kitty: number;
    /** Deals in a game (each player deals the same number of times). */
    rounds: number;
    dealDelay: number;
    botDelay: number;
    trickDelay: number;
    /** People at every seat: each swap waits for CONFIRM, not only the player's own. */
    everybodyConfirms?: boolean;
}

export const DEFAULT_RULES: ThreeFiveEightRules = { quotas: [8, 5, 3], kitty: 4, rounds: 9, dealDelay: 35, botDelay: 700, trickDelay: 900 };

export function nextSeat(seat: Seat, steps = 1): Seat {
    return SEATS[(SEATS.indexOf(seat) + steps) % SEATS.length];
}

/** Seats in play order starting with `first`. */
export function seatsFrom(first: Seat): Seat[] {
    return [0, 1, 2].map((i) => nextSeat(first, i));
}

/** The dealer must take 8, the next player 5, the third 3. */
export function quotasFor(dealer: Seat, rules: ThreeFiveEightRules): Record<Seat, number> {
    const [first, second, third] = seatsFrom(dealer);
    return { [first]: rules.quotas[0], [second]: rules.quotas[1], [third]: rules.quotas[2] } as Record<Seat, number>;
}

export function newDeck(random: () => number = Math.random): CardData[] {
    return shuffle(deckCards('full'), random);
}

export function rankValue(card: CardData): number {
    return RANKS_LOW_HIGH.indexOf(card.rank);
}

export function sameCard(a: CardData, b: CardData): boolean {
    return a.rank === b.rank && a.suit === b.suit;
}

export function without(cards: readonly CardData[], card: CardData): CardData[] {
    const i = cards.findIndex((c) => sameCard(c, card));
    return i === -1 ? [...cards] : [...cards.slice(0, i), ...cards.slice(i + 1)];
}

export function has(cards: readonly CardData[], card: CardData): boolean {
    return cards.some((c) => sameCard(c, card));
}

/** Follow the suit led if you can; otherwise anything (trump or not). */
export function legalCards(hand: readonly CardData[], trick: readonly Play[]): CardData[] {
    if (!trick.length) return [...hand];
    const led = trick[0].card.suit;
    const follow = hand.filter((c) => c.suit === led);
    return follow.length ? follow : [...hand];
}

/** Does `card` beat `best` (the card winning so far)? */
export function beats(card: CardData, best: CardData, led: Suit, trump: Trump): boolean {
    if (card.suit === best.suit) return rankValue(card) > rankValue(best);
    if (trump && card.suit === trump) return true;
    if (trump && best.suit === trump) return false;
    return card.suit === led && best.suit !== led;
}

/** The highest trump, else the highest card of the suit led. */
export function winningPlay(trick: readonly Play[], trump: Trump): Play {
    const led = trick[0].card.suit;
    return trick.reduce((best, play) => (beats(play.card, best.card, led, trump) ? play : best));
}

/** The highest card of a suit in a hand, or null. */
export function highestOf(hand: readonly CardData[], suit: Suit): CardData | null {
    return hand.filter((c) => c.suit === suit).reduce<CardData | null>((best, c) => (!best || rankValue(c) > rankValue(best) ? c : best), null);
}

/** One card given by a player who was over to one who was under. */
export interface Exchange {
    from: Seat;
    to: Seat;
}

/**
 * Who gives to whom before a deal: each trick over the quota last deal is one card for a
 * player who was under (the biggest shortfall first). Over and under always balance.
 */
export function exchangesFor(last: Record<Seat, number> | null): Exchange[] {
    if (!last) return [];
    const over = SEATS.filter((s) => last[s] > 0).map((s) => ({ seat: s, n: last[s] }));
    const under = SEATS.filter((s) => last[s] < 0).map((s) => ({ seat: s, n: -last[s] }));
    const out: Exchange[] = [];
    for (const giver of over) {
        for (let i = 0; i < giver.n; i++) {
            const taker = under.filter((u) => u.n > 0).sort((a, b) => b.n - a.n)[0];
            if (!taker) break;
            taker.n--;
            out.push({ from: giver.seat, to: taker.seat });
        }
    }
    return out;
}
