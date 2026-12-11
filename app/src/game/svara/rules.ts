import { deckCards, type CardData, type DeckKind } from '../../components';

/**
 * Pure „Свара“ math: the points of three cards, comparing hands, splitting a pot. No state, no timing.
 *
 * The points (one clear version of the folk rules): 7, 8, 9 by number, 10 / J / Q / K 10, A 11. A hand is worth
 * the most of: the cards of one suit added up; two aces 22; three of a kind added up (three aces 33) – three
 * sevens 34, the best hand. The seven of clubs is the joker: it counts 11 and joins the suit worth most, makes a
 * pair three of a kind (the pair + 11: K K + joker = 31) and is one of three sevens.
 */

export type Seat = 'you' | 'georgi' | 'maria';

/** Table order (clockwise). */
export const SEATS: readonly Seat[] = ['you', 'georgi', 'maria'];

/** 32 cards, 7 to A. */
export const SVARA_DECK: DeckKind = '7-A';

export interface SvaraRules {
    startingChips: number;
    /** Paid by every seat at the start of a hand (not again in a svara). */
    ante: number;
    /** Every bet and raise is exactly this much. */
    step: number;
    handSize: number;
    /** Raises allowed after the first bet of the round. */
    maxRaises: number;
    /** Pacing in ms. */
    dealDelay: number;
    botDelay: number;
    resultDelay: number;
}

export const DEFAULT_RULES: SvaraRules = {
    startingChips: 300,
    ante: 10,
    step: 10,
    handSize: 3,
    maxRaises: 3,
    dealDelay: 500,
    botDelay: 900,
    resultDelay: 1200,
};

/** The kinds of hands, for the text under a seat. */
export type Category = 'suit' | 'twoAces' | 'jokerPair' | 'three' | 'threeAces' | 'threeSevens';

export interface HandScore {
    points: number;
    category: Category;
}

export const JOKER: CardData = { rank: '7', suit: 'C' };
const isJoker = (c: CardData) => c.rank === JOKER.rank && c.suit === JOKER.suit;

/** The points of one card: 7, 8, 9 by number, 10 / J / Q / K 10, A 11 (the joker 11). */
export function cardPoints(card: CardData): number {
    if (isJoker(card)) return 11;
    if (card.rank === 'A') return 11;
    if (card.rank === 'J' || card.rank === 'Q' || card.rank === 'K' || card.rank === '10') return 10;
    return Number(card.rank);
}

/** A fresh, unshuffled deck of 32 cards. */
export function fullDeck(): CardData[] {
    return deckCards(SVARA_DECK);
}

/** The points of exactly three cards and what made them. */
export function evaluateHand(cards: readonly CardData[]): HandScore {
    if (cards.length !== 3) throw new Error(`Ръката трябва да е от 3 карти, а е ${cards.length}`);
    const joker = cards.find(isJoker);
    const rest = cards.filter((c) => c !== joker);
    const options: HandScore[] = [];
    // three sevens (the joker is one of them), three of a kind, three aces
    if (cards.every((c) => c.rank === '7')) options.push({ points: 34, category: 'threeSevens' });
    else if (cards.every((c) => c.rank === cards[0].rank)) options.push({ points: cards.reduce((s, c) => s + cardPoints(c), 0), category: cards[0].rank === 'A' ? 'threeAces' : 'three' });
    // the joker makes a pair three of a kind: the pair + 11 (two aces + joker = 33)
    if (joker && rest.length === 2 && rest[0].rank === rest[1].rank) options.push({ points: cardPoints(rest[0]) * 2 + 11, category: rest[0].rank === 'A' ? 'threeAces' : 'jokerPair' });
    // two aces (the joker is not an ace; joker + ace counts as one suit below)
    const aces = cards.filter((c) => c.rank === 'A').length;
    if (aces >= 2) options.push({ points: 22, category: 'twoAces' });
    // the best suit; the joker joins it
    const bySuit = new Map<string, number>();
    for (const c of rest) bySuit.set(c.suit, (bySuit.get(c.suit) ?? 0) + cardPoints(c));
    const best = Math.max(0, ...bySuit.values());
    options.push({ points: best + (joker ? 11 : 0), category: 'suit' });
    return options.reduce((a, b) => (b.points > a.points ? b : a));
}

/** > 0 when `a` beats `b`, < 0 when `b` beats `a`, 0 when they are equal (a svara). */
export function compareScores(a: HandScore, b: HandScore): number {
    return a.points - b.points;
}

/** The seats (from `scored`) holding the most points; several when they are equal. */
export function bestSeats(scored: ReadonlyArray<{ seat: Seat; score: HandScore }>): Seat[] {
    const top = Math.max(...scored.map((s) => s.score.points));
    return scored.filter((s) => s.score.points === top).map((s) => s.seat);
}

/** Seats in table order starting with the one after `from`, limited to `among`. */
export function orderAfter(from: Seat, among: readonly Seat[]): Seat[] {
    const start = SEATS.indexOf(from);
    return Array.from({ length: SEATS.length }, (_, i) => SEATS[(start + 1 + i) % SEATS.length]).filter((s) => among.includes(s));
}
