/** „Рулетка“ (European, one zero): the wheel, the bets of the table and what they pay. Pure. */

/** The numbers round the wheel, clockwise from the zero. */
export const WHEEL_ORDER: readonly number[] = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const RED: ReadonlySet<number> = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export type NumberColor = 'red' | 'black' | 'green';

export function colorOf(n: number): NumberColor {
    return n === 0 ? 'green' : RED.has(n) ? 'red' : 'black';
}

/**
 * The spots of the table: `n0`…`n36` (one number, 35 : 1), `col1`…`col3` (a column, 2 : 1), `doz1`…`doz3`
 * (a dozen, 2 : 1), `low` / `high` (1–18 / 19–36), `even` / `odd`, `red` / `black` (1 : 1). The zero loses
 * every bet but its own.
 */
export const OUTSIDE = ['col1', 'col2', 'col3', 'doz1', 'doz2', 'doz3', 'low', 'high', 'even', 'odd', 'red', 'black'] as const;
export const groups = new Map<string, number[]>();
for (let n = 1; n <= 36; n++) {
    if (n <= 3) groups.set('zero' + n, [0, n]);
    if (n % 3) groups.set('vertical' + n, [n, n + 1]);
    if (n <= 33) {
        groups.set('horizontal' + n, [n, n + 3]);
        if (n % 3) groups.set('corner' + n, [n, n + 1, n + 3, n + 4]);
    }
}
export const SPOTS: readonly string[] = [...Array.from({ length: 37 }, (_, n) => `n${n}`), ...OUTSIDE, ...groups.keys()];

/** Whether a bet on `spot` wins when `n` comes up. */
export function covers(spot: string, n: number): boolean {
    if (groups.has(spot)) return groups.get(spot)!.includes(n);
    if (spot.startsWith('n')) return Number(spot.slice(1)) === n;
    if (n === 0) return false;
    switch (spot) {
        case 'col1':
        case 'col2':
        case 'col3':
            return n % 3 === Number(spot[3]) % 3;
        case 'doz1':
        case 'doz2':
        case 'doz3':
            return Math.ceil(n / 12) === Number(spot[3]);
        case 'low':
            return n <= 18;
        case 'high':
            return n >= 19;
        case 'even':
            return n % 2 === 0;
        case 'odd':
            return n % 2 === 1;
        case 'red':
            return RED.has(n);
        case 'black':
            return !RED.has(n);
        default:
            return false;
    }
}

/** What a winning bet on `spot` pays, × the stake (the stake comes back too). */
export function odds(spot: string): number {
    if (groups.has(spot)) return groups.get(spot)!.length === 2 ? 17 : 8;
    if (spot.startsWith('n')) return 35;
    if (spot.startsWith('col') || spot.startsWith('doz')) return 2;
    return 1;
}

/** Everything the bets return when `n` comes up (stakes of the winning bets included). */
export function settleBets(bets: Readonly<Record<string, number>>, n: number): { win: number; winners: string[] } {
    let win = 0;
    const winners: string[] = [];
    for (const [spot, stake] of Object.entries(bets)) {
        if (stake <= 0 || !covers(spot, n)) continue;
        win += stake * (odds(spot) + 1);
        winners.push(spot);
    }
    return { win, winners };
}

/** The number a roll (0 ≤ roll < 1) gives: all 37 as likely. */
export function numberOf(roll: number): number {
    return Math.min(36, Math.max(0, Math.floor(roll * 37)));
}

export const CHIPS: readonly number[] = [5, 10, 25, 100, 500];
/** At most this much on one spot. */
export const SPOT_LIMIT = 2000;
