/**
 * Pure „Сик бо“ rules: three dice. „Малко“ (a total of 4 – 10) and „Голямо“ (11 – 17) pay 1 : 1 but lose to any
 * triple; a number 1 – 6 pays 1 : 1 for each die that shows it (2 : 1 on two, 3 : 1 on three); „Тройка“ (any three
 * of a kind) pays 30 : 1.
 */

export const NUMBER_BETS = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'] as const;
export type BetId = 'small' | 'big' | 'triple' | (typeof NUMBER_BETS)[number];
export const BET_IDS: readonly BetId[] = ['small', 'big', 'triple', ...NUMBER_BETS];

export const isTriple = (dice: readonly number[]) => dice[0] === dice[1] && dice[1] === dice[2];

/** What a bet of `stake` brings back on these dice (the stake included; 0 = lost). */
export function payout(bet: BetId, dice: readonly number[], stake: number): number {
    const sum = dice[0] + dice[1] + dice[2];
    if (bet === 'small') return !isTriple(dice) && sum >= 4 && sum <= 10 ? stake * 2 : 0;
    if (bet === 'big') return !isTriple(dice) && sum >= 11 && sum <= 17 ? stake * 2 : 0;
    if (bet === 'triple') return isTriple(dice) ? stake * 31 : 0;
    const n = Number(bet.slice(1));
    const hits = dice.filter((d) => d === n).length;
    return hits ? stake * (1 + hits) : 0;
}
