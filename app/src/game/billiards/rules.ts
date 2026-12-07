/** „Билярд“ (eight-ball against Георги): the balls, the groups and what a shot means. Pure. */

export type BallGroup = 'solids' | 'stripes';
export type Player = 'player' | 'bot';

export const BALLS: readonly number[] = Array.from({ length: 15 }, (_, i) => i + 1);
/** Drawn colours of balls 1–8 (9–15 are the same colours with a band). */
export const BALL_COLORS: readonly number[] = [0xe8b520, 0x2350b8, 0xc8302a, 0x6a3aa0, 0xe8742a, 0x2f8a4a, 0x8a2a2a, 0x141414];

export function groupOf(ball: number): BallGroup | 'eight' {
    return ball === 8 ? 'eight' : ball < 8 ? 'solids' : 'stripes';
}

export function colorOf(ball: number): number {
    return BALL_COLORS[(ball - 1) % 8];
}

export const other = (p: Player): Player => (p === 'player' ? 'bot' : 'player');
export const otherGroup = (g: BallGroup): BallGroup => (g === 'solids' ? 'stripes' : 'solids');

/** What happened in one shot (the physics tells it). */
export interface ShotResult {
    /** Object balls that fell (in order). */
    pocketed: number[];
    /** The first ball the cue ball touched, or null. */
    firstHit: number | null;
    /** The cue ball fell. */
    scratch: boolean;
}

export type FoulReason = 'scratch' | 'noHit' | 'wrongFirst';

/**
 * Whether a shot of `shooter` (with `group`, null = the table is still open) was a foul, and why.
 * `mineLeft` = balls of the group on the table before the shot (0 → the 8 is the shooter's ball).
 */
export function foulOf(result: ShotResult, group: BallGroup | null, mineLeft: number): FoulReason | null {
    if (result.scratch) return 'scratch';
    if (result.firstHit === null) return 'noHit';
    const first = groupOf(result.firstHit);
    if (group === null) return first === 'eight' ? 'wrongFirst' : null;
    if (mineLeft === 0) return first === 'eight' ? null : 'wrongFirst';
    return first === group ? null : 'wrongFirst';
}
