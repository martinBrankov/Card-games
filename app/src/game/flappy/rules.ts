/**
 * Rules of „Летящо птиче“ (our own flyer): a swallow flies right between the old fortress's stone columns; a tap
 * flaps it up, gravity pulls it down. Each column passed is a point, a gold coin in a gap one more. Touching a
 * column, the ground or the sky's edge ends the flight. Levels: the gap's size, the speed, gaps that move.
 */

export const FIELD = { width: 360, height: 520 };
export const GROUND = 480;
export const BIRD = { x: 100, r: 12 };
export const GRAVITY = 1300;
export const FLAP = -390;
export const COLUMN = { width: 54, spacing: 205 };

export interface Level {
    gap: number;
    speed: number;
    /** The gaps move up and down by this much, px (0 = still). */
    sway: number;
    /** A coin in a gap one time in this many. */
    coinEvery: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { gap: 160, speed: 120, sway: 0, coinEvery: 2 },
    medium: { gap: 135, speed: 150, sway: 0, coinEvery: 3 },
    hard: { gap: 132, speed: 165, sway: 30, coinEvery: 3 },
};

export interface Column {
    id: number;
    x: number;
    /** The gap's middle at rest, and a phase for its sway. */
    gapY: number;
    phase: number;
    passed: boolean;
    coin: boolean;
}

/** The gap's middle now. */
export const gapAt = (c: Column, sway: number, time: number): number => c.gapY + (sway ? Math.sin(time * 1.6 + c.phase) * sway : 0);

/** The bird (a circle at BIRD.x, y) touches a column's stone above or below its gap. */
export function hits(y: number, c: Column, gap: number, middle: number): boolean {
    const r = BIRD.r * 0.86;
    if (BIRD.x + r < c.x || BIRD.x - r > c.x + COLUMN.width) return false;
    const top = middle - gap / 2;
    const bottom = middle + gap / 2;
    // the nearest point of each stone block to the bird's middle
    const cx = Math.max(c.x, Math.min(BIRD.x, c.x + COLUMN.width));
    const above = Math.hypot(BIRD.x - cx, y - Math.min(y, top)) < r && y - r < top;
    const below = Math.hypot(BIRD.x - cx, y - Math.max(y, bottom)) < r && y + r > bottom;
    return above || below;
}

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}
