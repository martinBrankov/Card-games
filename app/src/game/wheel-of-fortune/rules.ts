/** „Колело на късмета“: the sectors of each risk and what they pay. Pure. */

export type WheelRisk = 'low' | 'medium' | 'high';

export const RISKS: readonly WheelRisk[] = ['low', 'medium', 'high'];

/**
 * The multiplier of each sector, clockwise from the top (20 per wheel). Each wheel returns ≈ 96 % of the
 * bets (the mean of its sectors): low 0,965 · medium 0,96 · high 0,95; the higher the risk, the more ×0.
 */
export const SECTORS: Record<WheelRisk, readonly number[]> = {
    low: [1.5, 0, 1.2, 1.2, 2, 1.2, 0, 1.2, 1.5, 0, 1.2, 1.2, 2, 0, 1.2, 1.5, 0, 1.2, 1.2, 0],
    medium: [3, 0, 1.5, 0, 2, 0, 1.5, 0, 2, 0, 3, 0, 1.5, 0, 2, 0, 1.2, 0, 1.5, 0],
    high: [10, 0, 0, 2, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0],
};

/** The sector a roll (0 ≤ roll < 1) lands on: every sector is as likely. */
export function sectorOf(risk: WheelRisk, roll: number): number {
    const n = SECTORS[risk].length;
    return Math.min(n - 1, Math.max(0, Math.floor(roll * n)));
}

export function payout(bet: number, risk: WheelRisk, sector: number): number {
    return Math.round(bet * (SECTORS[risk][sector] ?? 0));
}

/** What the wheel returns on average (for the rules text and the test). */
export function returnRate(risk: WheelRisk): number {
    const s = SECTORS[risk];
    return s.reduce((a, b) => a + b, 0) / s.length;
}
