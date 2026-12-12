/**
 * Rules of „Баскетбол“: a 60-second shoot-out. A basket is 2 points, 3 from far away, one more for a clean one
 * that touches nothing; three baskets in a row and on, the points count double („на огън“). Each shot is from a
 * new spot (seeded). The clock starts with the first shot; a ball in the air at the buzzer still counts.
 */

export const GAME_SECONDS = 60;
/** A basket from further than this (to the rim's middle), px, is worth 3. */
export const THREE_DISTANCE = 230;
/** Baskets in a row from which the points count double. */
export const FIRE_AT = 3;

export interface Level {
    /** How far the aiming dots reach, s of flight (0 = none). */
    preview: number;
    /** The spots: x from–to (the hoop is on the right). */
    spots: [number, number];
    /** The hoop moves up and down by this much, px (0 = still). */
    sway: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { preview: 1.1, spots: [70, 190], sway: 0 },
    medium: { preview: 0.45, spots: [40, 200], sway: 0 },
    hard: { preview: 0, spots: [30, 200], sway: 55 },
};

export interface Shot {
    made: boolean;
    /** Touched neither the rim nor the board. */
    clean: boolean;
    /** From further than the three-point distance. */
    far: boolean;
}

/** The points of a shot with `streak` baskets in a row before it (0 for a miss). */
export function pointsFor(shot: Shot, streak: number): number {
    if (!shot.made) return 0;
    const base = (shot.far ? 3 : 2) + (shot.clean ? 1 : 0);
    return streak + 1 >= FIRE_AT ? base * 2 : base;
}

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}

/** The next shooting spot's x for a level. */
export function nextSpot(level: string, seed: number): { x: number; seed: number } {
    const [lo, hi] = (LEVELS[level] ?? LEVELS.easy).spots;
    const r = nextRandom(seed);
    return { x: Math.round(lo + r.value * (hi - lo)), seed: r.seed };
}
