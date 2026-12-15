/** „Полет“: how the multiplier grows, where a flight ends, the bets and the auto cash-outs. Pure (the server and the game share it). */

/** The multiplier grows as e^(RATE · seconds): ×2 after 5,8 s, ×10 after 19 s. */
export const RATE = 0.12;
/** The house keeps 3 %: P(a flight reaches ×x) = 0,97 / x. */
export const RETURN = 0.97;
/** Betting before each flight, the pause after it, ms. */
export const BETTING_MS = 10000;
export const MAX_PLANES = 5;
export const validSlot = (slot: number) => Number.isInteger(slot) && slot >= 0 && slot < MAX_PLANES;
export const CRASHED_MS = 3500;
/** No flight goes further than this. */
export const MAX_MULTIPLIER = 1000;

export const FLIGHT_BETS: readonly number[] = [10, 20, 50, 100, 200, 500];
/** Auto cash-out choices (0 = off). */
export const AUTO_CHOICES: readonly number[] = [0, 1.2, 1.5, 2, 3, 5, 10];

/** The multiplier `ms` after take-off, to two decimals (rounded down). */
export function multiplierAt(ms: number): number {
    return Math.min(MAX_MULTIPLIER, Math.floor(100 * Math.exp((RATE * Math.max(0, ms)) / 1000)) / 100);
}

/** When the multiplier reaches `m`, ms after take-off. */
export function timeOf(m: number): number {
    return (Math.log(Math.max(1, m)) / RATE) * 1000;
}

/** Where a flight ends for a roll 0 ≤ roll < 1: ≥ ×x with chance 0,97 / x (×1,00 = it ends at take-off). */
export function crashPoint(roll: number): number {
    const x = Math.floor((RETURN * 100) / Math.max(1e-9, 1 - roll)) / 100;
    return Math.min(MAX_MULTIPLIER, Math.max(1, x));
}

/** What a cash-out at `m` pays for `stake` (whole chips). */
export function payout(stake: number, m: number): number {
    return Math.floor(stake * m);
}
