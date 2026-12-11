import { deckCards, type CardData } from '../../components';

/**
 * Pure „Карибски покер“ rules (Caribbean stud): you and the dealer get five cards, one of the dealer's face up;
 * you fold (the ante is lost) or raise twice the ante. The dealer plays only with ace-king or better; then the
 * better hand wins – the ante 1 : 1 and the raise by the pay table. No state, no timing.
 */

export type Category = 'highCard' | 'pair' | 'twoPair' | 'threeOfAKind' | 'straight' | 'flush' | 'fullHouse' | 'fourOfAKind' | 'straightFlush' | 'royalFlush';
export const CATEGORIES: readonly Category[] = ['highCard', 'pair', 'twoPair', 'threeOfAKind', 'straight', 'flush', 'fullHouse', 'fourOfAKind', 'straightFlush', 'royalFlush'];

/** The raise pays this × when you win (the dealer qualified). */
export const RAISE_PAYS: Record<Category, number> = { highCard: 1, pair: 1, twoPair: 2, threeOfAKind: 3, straight: 4, flush: 5, fullHouse: 7, fourOfAKind: 20, straightFlush: 50, royalFlush: 100 };

export interface Score {
    category: Category;
    strength: number;
    /** Ranks that break ties, most important first. */
    tiebreak: number[];
}

const VALUES: Record<string, number> = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14 };
export const rankValue = (c: CardData) => VALUES[c.rank];
export const fullDeck = () => deckCards('full');

/** What five cards make, with the ranks that break ties (A-2-3-4-5 is a straight to five). */
export function evaluate(cards: readonly CardData[]): Score {
    const values = cards.map(rankValue);
    const counts = new Map<number, number>();
    for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
    const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    const byGroups = groups.map(([v]) => v);
    const shape = groups.map(([, n]) => n).join('');
    const flush = cards.every((c) => c.suit === cards[0].suit);
    const sorted = [...values].sort((a, b) => b - a);
    let top = 0;
    if (counts.size === 5) {
        if (sorted[0] - sorted[4] === 4) top = sorted[0];
        else if (sorted.join() === '14,5,4,3,2') top = 5;
    }
    const score = (category: Category, tiebreak: number[]): Score => ({ category, strength: CATEGORIES.indexOf(category), tiebreak });
    if (top && flush) return score(top === 14 ? 'royalFlush' : 'straightFlush', [top]);
    if (shape === '41') return score('fourOfAKind', byGroups);
    if (shape === '32') return score('fullHouse', byGroups);
    if (flush) return score('flush', byGroups);
    if (top) return score('straight', [top]);
    if (shape === '311') return score('threeOfAKind', byGroups);
    if (shape === '221') return score('twoPair', byGroups);
    if (shape === '2111') return score('pair', byGroups);
    return score('highCard', byGroups);
}

/** > 0 when `a` beats `b`, < 0 when it loses, 0 when they are equal. */
export function compare(a: Score, b: Score): number {
    if (a.strength !== b.strength) return a.strength - b.strength;
    for (let i = 0; i < Math.max(a.tiebreak.length, b.tiebreak.length); i++) {
        const d = (a.tiebreak[i] ?? 0) - (b.tiebreak[i] ?? 0);
        if (d) return d;
    }
    return 0;
}

/** The dealer plays with ace-king or better (a pair or more, or an ace and a king). */
export function qualifies(s: Score): boolean {
    return s.strength > 0 || (s.tiebreak[0] === 14 && s.tiebreak[1] === 13);
}

export type Outcome = 'fold' | 'noQualify' | 'win' | 'lose' | 'push';

export interface Settlement {
    outcome: Outcome;
    /** What comes back to the bank (the stakes included). */
    returned: number;
    player: Score;
    dealer: Score;
}

/** The end of a round: what the ante and the raise bring back. */
export function settle(player: readonly CardData[], dealer: readonly CardData[], ante: number, raised: boolean): Settlement {
    const p = evaluate(player);
    const d = evaluate(dealer);
    if (!raised) return { outcome: 'fold', returned: 0, player: p, dealer: d };
    const raise = ante * 2;
    if (!qualifies(d)) return { outcome: 'noQualify', returned: ante * 2 + raise, player: p, dealer: d };
    const c = compare(p, d);
    if (c > 0) return { outcome: 'win', returned: ante * 2 + raise * (1 + RAISE_PAYS[p.category]), player: p, dealer: d };
    if (c < 0) return { outcome: 'lose', returned: 0, player: p, dealer: d };
    return { outcome: 'push', returned: ante + raise, player: p, dealer: d };
}

/** A simple strategy (the hint): raise with a pair or better, or with an ace and a king; else fold. */
export function shouldRaise(player: readonly CardData[]): boolean {
    const s = evaluate(player);
    return s.strength > 0 || (s.tiebreak[0] === 14 && s.tiebreak[1] === 13);
}
