/**
 * Rules of „Безкрайно бягане“ (our own endless runner): a fox runs right through an autumn forest at dusk. A tap
 * (or a slide up) jumps – a second tap in the air jumps once more; a slide down ducks under a low branch (in the air
 * it drops fast and ducks on landing). Stumps, log piles and boulders must be jumped, branches ducked. Acorns are
 * picked up on the way, a gold leaf now and then. The run gets faster; a hit ends it (on the easy level the fox has
 * three hearts). The score is the metres run plus 5 for every acorn and 25 for a gold leaf.
 */

export const FIELD = { width: 360, height: 420 };
export const GROUND = 350;
/** The fox: its left edge, its size running and ducking. */
export const FOX = { x: 60, w: 34, h: 40, duckH: 20 };
export const GRAVITY = 2600;
export const JUMP = -820;
export const AIR_JUMP = -700;
/** A slide down in the air drops this fast; ducking lasts this long, s. */
export const DIVE = 1300;
export const DUCK_S = 0.9;
/** Pixels in a metre; a hit's safety (only with hearts to spare). */
export const METRE = 40;
export const SAFE_S = 1.5;
export const POINTS = { acorn: 5, leaf: 25 };

export type ObstacleKind = 'stump' | 'logs' | 'rock' | 'branch';
export type ItemKind = 'acorn' | 'leaf';

/** Sizes: a ground obstacle stands on the ground; a branch hangs with its bottom `gap` above the ground. */
export const OBSTACLES: Record<ObstacleKind, { w: number; h: number; gap?: number }> = {
    stump: { w: 28, h: 30 },
    logs: { w: 58, h: 26 },
    rock: { w: 32, h: 46 },
    branch: { w: 72, h: 0, gap: 28 },
};

export interface Level {
    /** Speed at the start, its growth per second and its top, px/s. */
    start: number;
    accel: number;
    top: number;
    /** A branch one time in this many obstacles (0 = never); hearts. */
    branchEvery: number;
    hearts: number;
    /** The shortest gap between obstacles, in seconds of running. */
    gap: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { start: 210, accel: 3, top: 360, branchEvery: 5, hearts: 3, gap: 1.05 },
    medium: { start: 250, accel: 4.5, top: 440, branchEvery: 4, hearts: 1, gap: 0.95 },
    hard: { start: 290, accel: 6, top: 520, branchEvery: 3, hearts: 1, gap: 0.85 },
};

export interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}

/** The space an obstacle takes (a branch reaches from the top of the field down to its gap). */
export function obstacleBox(kind: ObstacleKind, x: number): Box {
    const o = OBSTACLES[kind];
    if (kind === 'branch') return { x, y: 0, w: o.w, h: GROUND - (o.gap ?? 0) };
    return { x, y: GROUND - o.h, w: o.w, h: o.h };
}

/** The fox's body: a little smaller than its picture, so near misses count as misses. */
export function foxBox(y: number, ducking: boolean): Box {
    const h = ducking ? FOX.duckH : FOX.h;
    return { x: FOX.x + 4, y: y - h + 3, w: FOX.w - 8, h: h - 5 };
}

export const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}
