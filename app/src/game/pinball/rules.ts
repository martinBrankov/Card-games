/** „Пинбол“: points and balls. Pure. */

export type PinHit = 'bumper' | 'kicker' | 'target';

export const POINTS: Record<PinHit, number> = { bumper: 100, kicker: 50, target: 250 };
/** All three targets lit. */
export const TARGETS_BONUS = 1000;
export const BALLS = 3;
