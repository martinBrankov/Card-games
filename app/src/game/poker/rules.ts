import { deckCards, type CardData, type DeckKind } from '../../components';

/** Pure poker math: hand categories, comparing hands, splitting a pot. No state, no timing. */

export type Seat = 'you' | 'georgi' | 'elena';

/** Table order (clockwise). */
export const SEATS: readonly Seat[] = ['you', 'georgi', 'elena'];

/** The deck of the game: 52 cards, no jokers. */
export const POKER_DECK: DeckKind = 'full';

export interface PokerRules {
    startingChips: number;
    /** Paid by every seat at the start of a hand. */
    ante: number;
    /** Every bet and raise is exactly this much. */
    step: number;
    handSize: number;
    /** Most cards a seat may swap. */
    maxDraw: number;
    /** Raises allowed after the first bet of a round. */
    maxRaises: number;
    /** Pacing in ms. */
    dealDelay: number;
    botDelay: number;
    resultDelay: number;
}

export const DEFAULT_RULES: PokerRules = {
    startingChips: 200,
    ante: 10,
    step: 10,
    handSize: 5,
    maxDraw: 3,
    maxRaises: 1,
    dealDelay: 500,
    botDelay: 900,
    resultDelay: 1200,
};

export type Category = 'highCard' | 'pair' | 'twoPair' | 'threeOfAKind' | 'straight' | 'flush' | 'fullHouse' | 'fourOfAKind' | 'straightFlush';

/** Weakest first: the index is the strength. */
export const CATEGORIES: readonly Category[] = ['highCard', 'pair', 'twoPair', 'threeOfAKind', 'straight', 'flush', 'fullHouse', 'fourOfAKind', 'straightFlush'];

export interface HandScore {
    category: Category;
    /** Index of the category in `CATEGORIES`. */
    strength: number;
    /** Ranks that break ties, most important first (the straight's top card counts the ace as 1 in A-2-3-4-5). */
    tiebreak: number[];
}

const RANK_VALUES: Record<string, number> = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14 };

/** 2 – 10 by number, J 11, Q 12, K 13, A 14. */
export function rankValue(card: CardData): number {
    return RANK_VALUES[card.rank];
}

/** A fresh, unshuffled deck of 52 cards. */
export function fullDeck(): CardData[] {
    return deckCards(POKER_DECK);
}

/** The straight's top card when `values` (5 distinct, any order) form one; A-2-3-4-5 counts as 5. Else 0. */
function straightTop(values: readonly number[]): number {
    const sorted = [...values].sort((a, b) => b - a);
    if (new Set(sorted).size !== sorted.length) return 0;
    if (sorted[0] - sorted[sorted.length - 1] === sorted.length - 1) return sorted[0];
    const wheel = [14, 5, 4, 3, 2];
    return sorted.length === 5 && wheel.every((v, i) => sorted[i] === v) ? 5 : 0;
}

/** Category and tie-breakers of exactly five cards. Suits have equal strength. */
export function evaluateHand(cards: readonly CardData[]): HandScore {
    if (cards.length !== 5) throw new Error(`Ръката трябва да е от 5 карти, а е ${cards.length}`);
    const values = cards.map(rankValue);
    const counts = new Map<number, number>();
    for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
    // groups: bigger group first, then higher rank
    const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    const shape = groups.map(([, n]) => n).join('');
    const flush = cards.every((c) => c.suit === cards[0].suit);
    const top = straightTop(values);
    const byGroups = groups.map(([v]) => v);

    const score = (category: Category, tiebreak: number[]): HandScore => ({ category, strength: CATEGORIES.indexOf(category), tiebreak });
    if (top && flush) return score('straightFlush', [top]);
    if (shape === '41') return score('fourOfAKind', byGroups);
    if (shape === '32') return score('fullHouse', byGroups);
    if (flush) return score('flush', byGroups);
    if (top) return score('straight', [top]);
    if (shape === '311') return score('threeOfAKind', byGroups);
    if (shape === '221') return score('twoPair', byGroups);
    if (shape === '2111') return score('pair', byGroups);
    return score('highCard', byGroups);
}

/** > 0 when `a` beats `b`, < 0 when `b` beats `a`, 0 when they are equal. */
export function compareScores(a: HandScore, b: HandScore): number {
    if (a.strength !== b.strength) return a.strength - b.strength;
    for (let i = 0; i < Math.max(a.tiebreak.length, b.tiebreak.length); i++) {
        const diff = (a.tiebreak[i] ?? 0) - (b.tiebreak[i] ?? 0);
        if (diff !== 0) return diff;
    }
    return 0;
}

/** The seats (from `scored`) holding the strongest hands; several when they are equal. */
export function bestSeats(scored: ReadonlyArray<{ seat: Seat; score: HandScore }>): Seat[] {
    let best: HandScore | null = null;
    for (const { score } of scored) if (!best || compareScores(score, best) > 0) best = score;
    return scored.filter(({ score }) => best && compareScores(score, best) === 0).map(({ seat }) => seat);
}

/**
 * Splits a pot between `winners` (already in table order from the dealer's left):
 * equal shares, and each chip left over goes to one winner in that order.
 */
export function splitPot(pot: number, winners: readonly Seat[]): Record<string, number> {
    const share = Math.floor(pot / winners.length);
    let rest = pot - share * winners.length;
    const out: Record<string, number> = {};
    for (const seat of winners) {
        out[seat] = share + (rest > 0 ? 1 : 0);
        if (rest > 0) rest--;
    }
    return out;
}

/** Seats in table order starting with the one after `from`, limited to `among`. */
export function orderAfter(from: Seat, among: readonly Seat[]): Seat[] {
    const start = SEATS.indexOf(from);
    return Array.from({ length: SEATS.length }, (_, i) => SEATS[(start + 1 + i) % SEATS.length]).filter((s) => among.includes(s));
}
