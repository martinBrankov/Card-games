import type { CardData } from '../../components';

/**
 * Pure „По-висока / по-ниска“ rules: a card is up; guess whether the next one (from a full shuffled deck each
 * time) is higher or lower – 2 is the lowest, A the highest. A right guess multiplies the pot by the fair odds of
 * that guess × 0,96; an equal rank changes nothing; a wrong one loses the pot. Take the pot at any time.
 */

export type Direction = 'higher' | 'lower';
const VALUES: Record<string, number> = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14 };
export const rankValue = (c: CardData) => VALUES[c.rank];
/** What a guess returns on average (the house keeps the rest). */
export const RETURN = 0.96;

/** How many of the 12 other ranks win the guess. */
export function winningRanks(card: CardData, dir: Direction): number {
    const v = rankValue(card);
    return dir === 'higher' ? 14 - v : v - 2;
}

/** The pot's multiplier for a right guess (0 = the guess cannot win: higher than an ace, lower than a two). */
export function multiplier(card: CardData, dir: Direction): number {
    const n = winningRanks(card, dir);
    return n ? Math.round((RETURN * 12 * 100) / n) / 100 : 0;
}

export type Outcome = 'right' | 'wrong' | 'equal';

export function judge(card: CardData, next: CardData, dir: Direction): Outcome {
    const a = rankValue(card);
    const b = rankValue(next);
    if (a === b) return 'equal';
    return (dir === 'higher' ? b > a : b < a) ? 'right' : 'wrong';
}
