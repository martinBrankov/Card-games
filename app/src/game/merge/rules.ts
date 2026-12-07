/** „Сливане“: the eleven treasures (sizes, points, colours), what comes next, scoring. Pure. */

/** Radius of each level, px (level 1 = index 0). */
export const RADII: readonly number[] = [13, 17, 22, 27, 33, 40, 48, 57, 66, 77, 90];
export const LEVELS = RADII.length;
/** Points for making a treasure of each level (two of level 11 vanish for `TOP_BONUS`). */
export const POINTS: readonly number[] = [0, 1, 3, 6, 10, 15, 21, 28, 36, 45, 55];
export const TOP_BONUS = 100;
/** Names, for texts and tests. */
export const NAMES: readonly string[] = ['медна монета', 'сребърна монета', 'златна монета', 'перла', 'кехлибар', 'нефрит', 'рубин', 'сапфир', 'изумруд', 'медальон', 'диамантено кълбо'];
/** Drawn colours until the pictures come. */
export const COLORS: readonly number[] = [0xb87333, 0xc4c6ce, 0xe2b85a, 0xf2ece0, 0xe08a1e, 0x3f9a6a, 0xb2223a, 0x2a4fa8, 0x1f8a4a, 0xd9a43a, 0xdff4ff];
/** The levels a new treasure can have and how often (only small ones are dropped). */
const SPAWN_WEIGHTS: readonly number[] = [5, 4, 3, 2, 1];

/** A seeded random 0…1 and the next seed (the logic keeps the seed: the same game gives the same treasures). */
export function nextRandom(seed: number): { value: number; seed: number } {
    const next = (seed * 16807) % 2147483647;
    return { value: next / 2147483647, seed: next };
}

/** The level (1…5) of a new treasure from a random 0…1. */
export function spawnLevel(random: number): number {
    const total = SPAWN_WEIGHTS.reduce((s, w) => s + w, 0);
    let x = random * total;
    for (let i = 0; i < SPAWN_WEIGHTS.length; i++) {
        x -= SPAWN_WEIGHTS[i];
        if (x < 0) return i + 1;
    }
    return SPAWN_WEIGHTS.length;
}

/** Points of a merge of two of `level`: the next level's points, or the bonus for the largest. */
export function mergePoints(level: number): number {
    return level >= LEVELS ? TOP_BONUS : POINTS[level];
}

export function radiusOf(level: number): number {
    return RADII[Math.max(1, Math.min(LEVELS, level)) - 1];
}
