import type { CardData } from '../../components';

/** What the pokers with a shared board have in common (Тексас холдем, Омаха): ranking five cards, the pots, who wins what. Pure. */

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

export function categoryOf(score: number): Category {
    return CATEGORIES[Math.floor(score / BASE ** 5)];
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
export function payouts(pots: readonly Pot[], scores: readonly number[], dealer: number, seats: number): number[] {
    const won = Array<number>(seats).fill(0);
    for (const pot of pots) {
        if (!pot.eligible.length) continue;
        const best = Math.max(...pot.eligible.map((s) => scores[s]));
        const winners = pot.eligible.filter((s) => scores[s] === best);
        const share = Math.floor(pot.amount / winners.length);
        let rest = pot.amount - share * winners.length;
        const order = winners.sort((a, b) => ((a - dealer + seats - 1) % seats) - ((b - dealer + seats - 1) % seats));
        for (const seat of order) {
            won[seat] += share + (rest > 0 ? 1 : 0);
            if (rest > 0) rest--;
        }
    }
    return won;
}
