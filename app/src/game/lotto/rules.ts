/** „Лото 6 от 49“: 49 numbers, a ticket of 6, 6 balls and a bonus ball, and what each prize pays. Pure. */

export const NUMBERS = 49;
export const PICKS = 6;
/** The main balls; one more (the bonus) is drawn after them. */
export const DRAWN = 6;

export type Prize = 'two' | 'three' | 'four' | 'five' | 'fiveBonus' | 'six';

/** × the bet. The whole table returns ≈ 86 % of the bets (exact: `returnRate`). */
export const PAYS: Readonly<Record<Prize, number>> = {
    two: 1,
    three: 18,
    four: 250,
    five: 4000,
    fiveBonus: 50_000,
    six: 1_000_000,
};

/** The prize of `hits` main numbers (the bonus counts only with 5). */
export function prizeOf(hits: number, bonusHit: boolean): Prize | null {
    if (hits >= 6) return 'six';
    if (hits === 5) return bonusHit ? 'fiveBonus' : 'five';
    if (hits === 4) return 'four';
    if (hits === 3) return 'three';
    if (hits === 2) return 'two';
    return null;
}

export function hitsOf(picks: readonly number[], drawn: readonly number[]): number[] {
    const set = new Set(drawn);
    return picks.filter((n) => set.has(n));
}

/** Different numbers 1–49 from a source of random numbers (a shuffle): 6 main balls and the bonus by default. */
export function drawNumbers(random: () => number, count = DRAWN + 1): number[] {
    const pool = Array.from({ length: NUMBERS }, (_, i) => i + 1);
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, count);
}

function choose(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    let r = 1;
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
    return r;
}

/** The exact chance of each count of main hits (hypergeometric: 6 of 49). */
export function hitChance(hits: number): number {
    return (choose(PICKS, hits) * choose(NUMBERS - PICKS, DRAWN - hits)) / choose(NUMBERS, DRAWN);
}

/** The exact return of a ticket (for the rules and the test): with 5 hits the bonus is the 6th pick 1 time in 43. */
export function returnRate(): number {
    const rest = NUMBERS - DRAWN;
    const five = hitChance(5);
    return hitChance(2) * PAYS.two + hitChance(3) * PAYS.three + hitChance(4) * PAYS.four + five * ((rest - 1) / rest) * PAYS.five + (five / rest) * PAYS.fiveBonus + hitChance(6) * PAYS.six;
}
