/** „Кено“: 80 numbers, 1–10 picks, 20 drawn, and what each count of hits pays. Pure. */

export const NUMBERS = 80;
export const DRAWN = 20;
export const MAX_PICKS = 10;

/**
 * What a ticket of `picks` numbers pays (× the bet) for 0, 1, 2… hits. Each table returns 92–95 % of the
 * bets (exact, from the hypergeometric odds of `h` hits among 20 of 80).
 */
export const PAYS: Readonly<Record<number, readonly number[]>> = {
    1: [0, 3.7],
    2: [0, 1, 9],
    3: [0, 0, 2.5, 42],
    4: [0, 0, 2, 6, 80],
    5: [0, 0, 1, 3, 16, 350],
    6: [0, 0, 0.5, 2, 7, 55, 1100],
    7: [0, 0, 0.5, 1, 4, 25, 150, 2500],
    8: [0, 0, 0, 1, 2, 13, 80, 700, 7000],
    9: [0, 0, 0, 1, 1.5, 5, 30, 200, 2000, 10000],
    10: [0, 0, 0, 0.5, 1.5, 4, 15, 75, 500, 2500, 10000],
};

export function multiplier(picks: number, hits: number): number {
    return PAYS[picks]?.[hits] ?? 0;
}

export function hitsOf(picks: readonly number[], drawn: readonly number[]): number[] {
    const set = new Set(drawn);
    return picks.filter((n) => set.has(n));
}

/** Twenty different numbers 1–80 from a source of random numbers (a shuffle). */
export function drawNumbers(random: () => number, count = DRAWN): number[] {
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

/** The exact return of a ticket of `picks` numbers (for the rules and the test). */
export function returnRate(picks: number): number {
    const all = choose(NUMBERS, DRAWN);
    return (PAYS[picks] ?? []).reduce((sum, m, h) => sum + (m * choose(picks, h) * choose(NUMBERS - picks, DRAWN - h)) / all, 0);
}
