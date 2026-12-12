/**
 * Rules of „Стрелба с лък“: a 122 cm target face of ten rings (10 in the middle, an X inside it); six ends of three
 * arrows. An arrow lands where the sight was, lower when the bow was not fully drawn, carried by the wind, and a
 * little off at random (by distance). Points in cm on the face, x right, y up from its middle.
 */

export const FACE_RADIUS = 61;
export const RING = FACE_RADIUS / 10;
export const ENDS = 6;
export const ARROWS = 3;

export interface Level {
    distance: number;
    /** Px a cm of the face on screen. */
    scale: number;
    /** The wind: up to this many m/s either way; the drift per m/s, cm. */
    wind: number;
    drift: number;
    /** The drop of an under-drawn arrow at full lack of draw, cm. */
    drop: number;
    /** The random spread, cm; the sight's sway, cm. */
    spread: number;
    sway: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { distance: 30, scale: 2.2, wind: 1.5, drift: 4, drop: 150, spread: 2, sway: 5 },
    medium: { distance: 50, scale: 1.6, wind: 3, drift: 7, drop: 200, spread: 3, sway: 8 },
    hard: { distance: 70, scale: 1.15, wind: 4.5, drift: 10, drop: 250, spread: 4, sway: 11 },
};

export interface Hit {
    x: number;
    y: number;
    /** 0 (off the face) to 10. */
    score: number;
    /** Inside the X ring. */
    x10: boolean;
}

/** What an arrow at (x, y) scores. */
export function scoreAt(x: number, y: number): Hit {
    const r = Math.hypot(x, y);
    if (r > FACE_RADIUS) return { x, y, score: 0, x10: false };
    return { x, y, score: Math.min(10, 10 - Math.floor(r / RING)), x10: r <= RING / 2 };
}

/** Where an arrow aimed at (x, y) lands: the drop of an under-drawn bow, the wind's drift, a random spread. */
export function landing(level: string, aimX: number, aimY: number, draw: number, wind: number, r1: number, r2: number): { x: number; y: number } {
    const lv = LEVELS[level] ?? LEVELS.easy;
    const lack = 1 - Math.max(0, Math.min(1, draw));
    const spread = Math.sqrt(r1) * lv.spread;
    const a = r2 * Math.PI * 2;
    return { x: aimX + wind * lv.drift + Math.cos(a) * spread, y: aimY - lack * lack * lv.drop + Math.sin(a) * spread };
}

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}

/** A new wind for a level (m/s, + = to the right). */
export function windFor(level: string, seed: number): { wind: number; seed: number } {
    const r = nextRandom(seed);
    const lv = LEVELS[level] ?? LEVELS.easy;
    return { wind: Math.round((r.value * 2 - 1) * lv.wind * 10) / 10, seed: r.seed };
}
