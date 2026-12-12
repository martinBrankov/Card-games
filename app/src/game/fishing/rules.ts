/**
 * Rules of „Риболов“: a lake seen from the side, fish of our waters swimming at their depths. The hook goes where
 * the player taps the water; a fish near it comes, nibbles, then bites – a tap in the bite's short window hooks it
 * (a tap too early scares the fish away). Then the fight: holding reels in and raises the line's tension (fast
 * while the fish pulls), letting go eases it but the fish takes line; too much tension snaps the line, too long
 * slack and the fish gets away. A two-minute session; each fish has its points.
 */

export const FIELD = { width: 360, height: 520 };
export const SURFACE = 110;
export const BOTTOM = 500;
/** The rod's tip (the line hangs from it). */
export const TIP = { x: 300, y: 70 };
export const SESSION = 120;

export interface Kind {
    name: string;
    points: number;
    /** Depth band (px below the surface). */
    depth: [number, number];
    speed: number;
    /** How hard it pulls (0–1) and how long, s. */
    strength: number;
    /** Body length, px. */
    size: number;
    /** How often it comes among the fish (a weight). */
    weight: number;
    colour: number;
}

export const KINDS: Kind[] = [
    { name: 'Цаца', points: 1, depth: [20, 120], speed: 70, strength: 0.15, size: 22, weight: 5, colour: 0xb0bec5 },
    { name: 'Костур', points: 3, depth: [60, 220], speed: 55, strength: 0.35, size: 34, weight: 4, colour: 0x9ccc65 },
    { name: 'Шаран', points: 6, depth: [180, 340], speed: 40, strength: 0.55, size: 50, weight: 3, colour: 0xd4a24c },
    { name: 'Щука', points: 10, depth: [100, 280], speed: 75, strength: 0.75, size: 62, weight: 2, colour: 0x6d8f4e },
    { name: 'Сом', points: 15, depth: [300, 380], speed: 32, strength: 0.95, size: 78, weight: 1, colour: 0x5d4e43 },
    { name: 'Стара обувка', points: 0, depth: [360, 385], speed: 0, strength: 0.1, size: 30, weight: 0.6, colour: 0x6d4c41 },
];

export interface Level {
    fish: number;
    /** The bite's window, s; how much the fish's pull counts. */
    window: number;
    pull: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { fish: 7, window: 1.0, pull: 0.75 },
    medium: { fish: 6, window: 0.7, pull: 1 },
    hard: { fish: 5, window: 0.45, pull: 1.25 },
};

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}

/** A kind of fish by the weights. */
export function pickKind(r: number): number {
    const total = KINDS.reduce((s, k) => s + k.weight, 0);
    let at = r * total;
    for (let i = 0; i < KINDS.length; i++) {
        at -= KINDS[i].weight;
        if (at < 0) return i;
    }
    return 0;
}

/** Reeling speed, px/s; the tension's rise while reeling (plus the fish's pull) and its fall at rest, per s. */
export const REEL = 70;
export const TENSION_UP = 0.22;
export const TENSION_PULL = 0.75;
export const TENSION_DOWN = 0.55;
/** Line the fish takes while it pulls and the line is not reeled, px/s (by its strength). */
export const RUN = 55;
/** Slack: tension under this for this long and the fish is gone. */
export const SLACK = 0.06;
export const SLACK_S = 2.2;
