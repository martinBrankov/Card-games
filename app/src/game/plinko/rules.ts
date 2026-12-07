/** „Плинко“: the numbers of the game – rows, slots, the multipliers of each risk, bets, the bank. Pure. */

export type PlinkoRisk = 'low' | 'medium' | 'high';

/** Rows of pegs; the balls land in ROWS + 1 slots. */
export const ROWS = 12;
export const SLOTS = ROWS + 1;

/**
 * What each slot pays (× the bet), left to right, per risk – set from the spread the real physics gives
 * (measured over 8000 balls by the simulation: 0.1 · 0.6 · 2.2 · 6 · 11.7 · 19 · 21.1 % from the edge
 * to the middle), so each table returns ≈ 97 % of the bets.
 */
export const MULTIPLIERS: Record<PlinkoRisk, readonly number[]> = {
    low: [9, 3, 1.4, 1.2, 1.1, 1, 0.4, 1, 1.1, 1.2, 1.4, 3, 9],
    medium: [24, 8, 3, 1.6, 0.9, 0.6, 0.3, 0.6, 0.9, 1.6, 3, 8, 24],
    high: [100, 14, 5, 1.5, 0.5, 0.2, 0.2, 0.2, 0.5, 1.5, 5, 14, 100],
};

export const RISKS: readonly PlinkoRisk[] = ['low', 'medium', 'high'];
export const BETS: readonly number[] = [10, 20, 50, 100, 200, 500];
export const START_BALANCE = 1000;
/** Balls in the air at once. */
export const MAX_BALLS = 10;

/** The win of a ball: the bet × its slot's multiplier, rounded to whole chips. */
export function payout(bet: number, risk: PlinkoRisk, slot: number): number {
    return Math.round(bet * (MULTIPLIERS[risk][slot] ?? 0));
}

/** „10“, „1,6“, „0,2“ – a multiplier as written on its slot. */
export function multiplierText(m: number): string {
    return String(m).replace('.', ',');
}
