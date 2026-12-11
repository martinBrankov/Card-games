import { deckCards, type CardData } from '../../components';

/**
 * Pure „Видео покер“ rules („Вале или по-добре“): five cards, hold any, draw the rest once; the final hand pays its
 * bet times the pay table (a pair of jacks or better at least). No state, no timing.
 */

export type HandKind = 'royalFlush' | 'straightFlush' | 'fourOfAKind' | 'fullHouse' | 'flush' | 'straight' | 'threeOfAKind' | 'twoPair' | 'jacksOrBetter' | 'nothing';

/** The pay table, best first: the bet × this (the usual 9 / 6 table, ≈ 99,5 % with perfect play). */
export const PAYS: readonly { kind: HandKind; pay: number }[] = [
    { kind: 'royalFlush', pay: 250 },
    { kind: 'straightFlush', pay: 50 },
    { kind: 'fourOfAKind', pay: 25 },
    { kind: 'fullHouse', pay: 9 },
    { kind: 'flush', pay: 6 },
    { kind: 'straight', pay: 4 },
    { kind: 'threeOfAKind', pay: 3 },
    { kind: 'twoPair', pay: 2 },
    { kind: 'jacksOrBetter', pay: 1 },
];

export const payOf = (kind: HandKind) => PAYS.find((p) => p.kind === kind)?.pay ?? 0;

const VALUES: Record<string, number> = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14 };
export const rankValue = (c: CardData) => VALUES[c.rank];
export const fullDeck = () => deckCards('full');

/** What five cards make. */
export function evaluate(cards: readonly CardData[]): HandKind {
    if (cards.length !== 5) return 'nothing';
    const values = cards.map(rankValue).sort((a, b) => a - b);
    const counts = new Map<number, number>();
    for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
    const groups = [...counts.values()].sort((a, b) => b - a);
    const flush = cards.every((c) => c.suit === cards[0].suit);
    const distinct = counts.size === 5;
    const wheel = values.join() === '2,3,4,5,14';
    const straight = distinct && (values[4] - values[0] === 4 || wheel);
    if (straight && flush) return values[0] === 10 ? 'royalFlush' : 'straightFlush';
    if (groups[0] === 4) return 'fourOfAKind';
    if (groups[0] === 3 && groups[1] === 2) return 'fullHouse';
    if (flush) return 'flush';
    if (straight) return 'straight';
    if (groups[0] === 3) return 'threeOfAKind';
    if (groups[0] === 2 && groups[1] === 2) return 'twoPair';
    if (groups[0] === 2) {
        const pair = [...counts.entries()].find(([, n]) => n === 2)![0];
        if (pair >= 11) return 'jacksOrBetter';
    }
    return 'nothing';
}

/**
 * The cards to hold (indexes) by a simple strategy, as a hint: a paying hand or four to a royal / flush /
 * straight flush; three of a kind or two pair kept with what made them; a high pair; four to a flush; a low pair;
 * four to an outside straight; the high cards (J – A, two at most); else nothing.
 */
export function suggestHold(cards: readonly CardData[]): number[] {
    const kind = evaluate(cards);
    const all = cards.map((_, i) => i);
    if (['royalFlush', 'straightFlush', 'fourOfAKind', 'fullHouse', 'flush', 'straight'].includes(kind)) return all;
    const bySuit = (s: string) => all.filter((i) => cards[i].suit === s);
    const value = (i: number) => rankValue(cards[i]);
    const counts = new Map<number, number[]>();
    for (const i of all) counts.set(value(i), [...(counts.get(value(i)) ?? []), i]);
    const sets = [...counts.values()].filter((g) => g.length >= 2);
    for (const s of ['S', 'H', 'D', 'C']) {
        const same = bySuit(s);
        const royal = same.filter((i) => value(i) >= 10);
        if (royal.length >= 4) return royal;
    }
    if (kind === 'threeOfAKind' || kind === 'twoPair') return sets.flat().sort((a, b) => a - b);
    if (kind === 'jacksOrBetter') return sets.flat();
    for (const s of ['S', 'H', 'D', 'C']) if (bySuit(s).length >= 4) return bySuit(s).slice(0, 4);
    if (sets.length) return sets.flat();
    const unique = [...new Set(all.map(value))].sort((a, b) => a - b);
    for (let i = 0; i + 3 < unique.length; i++) {
        if (unique[i + 3] - unique[i] === 3 && unique[i] >= 2 && unique[i + 3] <= 13) return unique.slice(i, i + 4).map((v) => counts.get(v)![0]).sort((a, b) => a - b);
    }
    return all.filter((i) => value(i) >= 11).slice(0, 2);
}
