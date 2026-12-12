/**
 * Rules of „Космически стрелец“ (our own space shooter): a small gold-edged ship at the bottom fires by itself;
 * the player only steers it left and right with a finger. Waves come from the top: crystal probes that weave and
 * shoot, meteors that take three hits, and every fifth wave a warden – a big ship that sweeps and fires fans of
 * three. Hits cost a life (three to start); pickups give a twin gun, a shield or a life. Levels: the enemies'
 * speed, how often they fire and how fast their shots fly.
 */

export const FIELD = { width: 360, height: 520 };
export const SHIP = { y: 466, r: 16, speed: 900, lives: 3 };
/** The player's gun: shots per second and their speed; a twin gun lasts this long. */
export const GUN = { every: 0.26, speed: 560, r: 3, twinFor: 8 };
/** After a hit the ship is safe for a while (it blinks); a shield's hit gives a shorter one. */
export const SAFE = { hit: 1.6, shield: 0.8 };
export const PICKUP = { r: 11, speed: 80 };

export type EnemyKind = 'probe' | 'rock' | 'warden';
export type PickupKind = 'twin' | 'shield' | 'life';

export const KINDS: Record<EnemyKind, { r: number; hp: number; points: number; drop: number }> = {
    probe: { r: 14, hp: 1, points: 10, drop: 0.06 },
    rock: { r: 20, hp: 3, points: 20, drop: 0.12 },
    warden: { r: 34, hp: 26, points: 200, drop: 1 },
};

export interface Level {
    /** The enemies' speed (×). */
    speed: number;
    /** A probe's shots per second; the warden fires a fan this often (s). */
    fire: number;
    wardenEvery: number;
    shotSpeed: number;
    /** Enemies in the first wave; each wave adds one; each wave is this much faster (×). */
    waveSize: number;
    ramp: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { speed: 1, fire: 0.14, wardenEvery: 1.8, shotSpeed: 160, waveSize: 6, ramp: 0.04 },
    medium: { speed: 1.2, fire: 0.24, wardenEvery: 1.4, shotSpeed: 195, waveSize: 8, ramp: 0.06 },
    hard: { speed: 1.4, fire: 0.36, wardenEvery: 1.1, shotSpeed: 230, waveSize: 10, ramp: 0.08 },
};

/** Every fifth wave is a warden's. */
export const isWardenWave = (wave: number): boolean => wave % 5 === 0;

/** Two circles touch. */
export const touches = (ax: number, ay: number, ar: number, bx: number, by: number, br: number): boolean => (ax - bx) ** 2 + (ay - by) ** 2 < (ar + br) ** 2;

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}
