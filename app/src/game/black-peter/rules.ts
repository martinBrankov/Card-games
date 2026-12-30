import { RANKS, deckCards, shuffle, type CardData } from '../../components';

/** Seats in the order of play (clockwise): you first, then the three bots left to right. */
export const SEATS = [0, 1, 2, 3] as const;
export type Seat = 0 | 1 | 2 | 3;
export const HUMAN: Seat = 0;

/**
 * The card without a pair. It is a card no 9 – A deck has (the 2 of spades), so it can never pair up;
 * the view swaps its face for the Black Peter picture.
 */
export const PETER: CardData = { rank: '2', suit: 'S' };

export const sameCard = (a: CardData, b: CardData): boolean => a.rank === b.rank && a.suit === b.suit;
export const isPeter = (card: CardData): boolean => sameCard(card, PETER);
const isBlackSuit = (card: CardData): boolean => card.suit === 'S' || card.suit === 'C';

/** Two cards of one value and one colour (9♥ + 9♦, 9♣ + 9♠). Black Peter pairs with nothing. */
export function isPair(a: CardData, b: CardData): boolean {
    return !isPeter(a) && !isPeter(b) && a.rank === b.rank && isBlackSuit(a) === isBlackSuit(b) && !sameCard(a, b);
}

/** The 25 cards: 9 – A in every suit plus Black Peter. */
export function newDeck(): CardData[] {
    return [...deckCards('9-A'), PETER];
}

/** A shuffled deck; `random` makes it testable. */
export function shuffledDeck(random: () => number = Math.random): CardData[] {
    return shuffle(newDeck(), random);
}

/** Deals the whole deck from the top, the human first: 7 / 6 / 6 / 6, with fewer players 9 / 8 / 8 or 13 / 12. */
export function dealHands(deck: readonly CardData[], empty: readonly boolean[] = []): CardData[][] {
    const players = SEATS.filter((seat) => !empty[seat]);
    let at = 0;
    return SEATS.map((seat) => {
        const place = players.indexOf(seat);
        if (place < 0) return [];
        const size = Math.floor(deck.length / players.length) + (place < deck.length % players.length ? 1 : 0);
        const hand = deck.slice(at, at + size);
        at += size;
        return hand;
    });
}

/** Takes every pair out of a hand (the earlier card pairs first). Returns what is left and the pairs. */
export function removePairs(hand: readonly CardData[]): { hand: CardData[]; pairs: [CardData, CardData][] } {
    const left: CardData[] = [];
    const pairs: [CardData, CardData][] = [];
    for (const card of hand) {
        const mate = left.findIndex((other) => isPair(other, card));
        if (mate >= 0) pairs.push([left.splice(mate, 1)[0], card]);
        else left.push(card);
    }
    return { hand: left, pairs };
}

/** Seats that still hold cards. */
export function activeSeats(hands: readonly (readonly CardData[])[]): Seat[] {
    return SEATS.filter((seat) => hands[seat].length > 0);
}

/** The first seat after `from` (clockwise) that holds cards, or null if only `from` (or nobody) does. */
export function nextActive(hands: readonly (readonly CardData[])[], from: Seat): Seat | null {
    for (let step = 1; step < SEATS.length; step++) {
        const seat = ((from + step) % SEATS.length) as Seat;
        if (hands[seat].length > 0) return seat;
    }
    return null;
}

/** Whoever holds Black Peter when everybody else is out. */
export function loserOf(hands: readonly (readonly CardData[])[]): Seat | null {
    const active = activeSeats(hands);
    return active.length === 1 ? active[0] : null;
}

export { RANKS };

/** Index of a card for a bot to pick: uniformly random among the donor's positions. */
export function randomIndex(count: number, random: () => number): number {
    return Math.min(count - 1, Math.floor(random() * count));
}
