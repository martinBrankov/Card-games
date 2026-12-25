import { deckCards, shuffle, type CardData, type DeckKind } from '../../components';

/** Pure Pot-Limit Omaha math: hand ranking, pots and payouts. No state, no timing. */

/** Three seats: 0 = the player (bottom), 1 = Георги (top left), 2 = Елена (top right), clockwise from the player. */
export const SEATS = 3;
/** Private cards per seat. */
export const HOLE_CARDS = 4;
export const OMAHA_DECK: DeckKind = 'full';

export type Street = 'preflop' | 'flop' | 'turn' | 'river';

export interface OmahaRules {
    startingChips: number;
    smallBlind: number;
    bigBlind: number;
    /** Pacing in ms. */
    dealGap: number;
    botDelay: number;
    streetDelay: number;
    dealPause: number;
    /** People at every seat: the game goes on until one seat has all the chips, not until the player is out. */
    lastOneWins?: boolean;
}

export const DEFAULT_RULES: OmahaRules = {
    startingChips: 1000,
    smallBlind: 10,
    bigBlind: 20,
    dealGap: 160,
    botDelay: 900,
    streetDelay: 900,
    dealPause: 1100,
};

/** Hand categories, weakest first. */
export const CATEGORIES = ['high', 'pair', 'twoPair', 'trips', 'straight', 'flush', 'fullHouse', 'quads', 'straightFlush'] as const;
export type Category = (typeof CATEGORIES)[number];

const BASE = 15;

/** 2–10 by number, J 11, Q 12, K 13, A 14. */
export function rankValue(card: CardData): number {
    const r = card.rank;
    if (r === 'A') return 14;
    if (r === 'K') return 13;
    if (r === 'Q') return 12;
    if (r === 'J') return 11;
    return Number(r);
}

/** A fresh shuffled 52-card deck. */
export function newDeck(random: () => number = Math.random): CardData[] {
    return shuffle(deckCards(OMAHA_DECK), random);
}

/** Score of exactly five cards: category first, then the tie-breaking ranks. Higher wins. */
export function evaluateFive(cards: readonly CardData[]): number {
    const values = cards.map(rankValue).sort((a, b) => b - a);
    const flush = cards.every((c) => c.suit === cards[0].suit);
    const counts = new Map<number, number>();
    for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
    // groups ordered by size, then by rank: [[rank, count], …]
    const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    let straightHigh = 0;
    if (groups.length === 5) {
        if (values[0] - values[4] === 4) straightHigh = values[0];
        else if (values[0] === 14 && values[1] === 5 && values[4] === 2) straightHigh = 5; // the wheel A-2-3-4-5
    }
    let category: number;
    let tie = groups.map((g) => g[0]);
    if (straightHigh && flush) category = 8;
    else if (groups[0][1] === 4) category = 7;
    else if (groups[0][1] === 3 && groups[1]?.[1] === 2) category = 6;
    else if (flush) category = 5;
    else if (straightHigh) category = 4;
    else if (groups[0][1] === 3) category = 3;
    else if (groups[0][1] === 2 && groups[1]?.[1] === 2) category = 2;
    else if (groups[0][1] === 2) category = 1;
    else category = 0;
    if (straightHigh) tie = [straightHigh];
    let score = category;
    for (let i = 0; i < 5; i++) score = score * BASE + (tie[i] ?? 0);
    return score;
}

/**
 * Omaha: the best five cards made of exactly two of the four private cards and exactly three of the
 * board (60 candidates on a full board). With fewer than five board cards only the cards that exist are used.
 */
export function evaluate(hole: readonly CardData[], board: readonly CardData[]): number {
    if (board.length < 3) throw new Error('Omaha needs at least three board cards to rank a hand');
    let best = -1;
    for (let a = 0; a < hole.length - 1; a++)
        for (let b = a + 1; b < hole.length; b++)
            for (let c = 0; c < board.length - 2; c++)
                for (let d = c + 1; d < board.length - 1; d++)
                    for (let e = d + 1; e < board.length; e++) best = Math.max(best, evaluateFive([hole[a], hole[b], board[c], board[d], board[e]]));
    return best;
}

export function categoryOf(score: number): Category {
    return CATEGORIES[Math.floor(score / BASE ** 5)];
}

// ---------------------------------------------------------------- pots

/** The part of the biggest contribution nobody matched: it goes back to its owner before the pots are made. */
export function uncalled(committed: readonly number[]): { seat: number; amount: number } | null {
    const sorted = [...committed].sort((a, b) => b - a);
    const amount = sorted[0] - (sorted[1] ?? 0);
    if (amount <= 0) return null;
    return { seat: committed.indexOf(sorted[0]), amount };
}


export interface Pot {
    amount: number;
    /** Seats that can win it (did not fold and paid in this layer). */
    eligible: number[];
}

/**
 * Main pot and side pots from what each seat put in this hand.
 * Folded seats still pay into the layers they reached but cannot win them.
 */
export function buildPots(committed: readonly number[], folded: readonly boolean[]): Pot[] {
    const levels = [...new Set(committed.filter((c) => c > 0))].sort((a, b) => a - b);
    const pots: Pot[] = [];
    let previous = 0;
    for (const level of levels) {
        const payers = committed.map((c, seat) => (c >= level ? seat : -1)).filter((s) => s >= 0);
        const amount = payers.length * (level - previous);
        const eligible = payers.filter((s) => !folded[s]);
        if (eligible.length === 0 && pots.length) pots[pots.length - 1].amount += amount; // nobody left to win it: goes to the layer below
        else pots.push({ amount, eligible });
        previous = level;
    }
    return pots;
}

/**
 * What each seat wins. `scores[seat]` is the hand score of the seats still in. A tied pot is split;
 * the odd chip goes to the first winner left of the dealer.
 */
export function payouts(pots: readonly Pot[], scores: readonly number[], dealer: number): number[] {
    const won = Array<number>(SEATS).fill(0);
    for (const pot of pots) {
        if (!pot.eligible.length) continue;
        const best = Math.max(...pot.eligible.map((s) => scores[s]));
        const winners = pot.eligible.filter((s) => scores[s] === best);
        const share = Math.floor(pot.amount / winners.length);
        let rest = pot.amount - share * winners.length;
        const order = winners.sort((a, b) => ((a - dealer + SEATS - 1) % SEATS) - ((b - dealer + SEATS - 1) % SEATS));
        for (const seat of order) {
            won[seat] += share + (rest > 0 ? 1 : 0);
            if (rest > 0) rest--;
        }
    }
    return won;
}
