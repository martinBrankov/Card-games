import type { EnemyKind, PickupKind } from './rules';

export interface Ship {
    x: number;
    /** Where the finger leads it. */
    target: number;
    lives: number;
    shield: boolean;
    /** Seconds of twin gun left. */
    twin: number;
    /** Seconds of safety (blinking) left after a hit. */
    safe: number;
    /** Seconds to the next shot. */
    cool: number;
}

export interface Enemy {
    id: number;
    kind: EnemyKind;
    x: number;
    y: number;
    /** Its velocity now (for aiming and dodging). */
    vx: number;
    vy: number;
    /** A probe weaves round x0; a meteor spins; the warden sweeps. */
    x0: number;
    amp: number;
    phase: number;
    age: number;
    hp: number;
    maxHp: number;
    /** Seconds to its next shot. */
    cool: number;
    spin: number;
}

export interface Shot {
    id: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    mine: boolean;
    twin?: boolean;
}

export interface Pickup {
    id: number;
    kind: PickupKind;
    x: number;
    y: number;
}

/** An enemy waiting to come in, `at` seconds after its wave began. */
export interface Spawn {
    at: number;
    kind: EnemyKind;
    x0: number;
    amp: number;
    phase: number;
    /** Falling speed, px/s. */
    vy: number;
}

export interface SpaceShooterContext {
    level: string;
    ship: Ship;
    enemies: Enemy[];
    shots: Shot[];
    pickups: Pickup[];
    /** The rest of this wave's enemies. */
    queue: Spawn[];
    wave: number;
    /** Seconds since the wave began; seconds of pause before the next one. */
    waveTime: number;
    pause: number;
    time: number;
    /** Waiting for the first touch. */
    waiting: boolean;
    score: number;
    kills: number;
    seed: number;
    nextId: number;
    over: boolean;
}

export type SpaceShooterEvent = { type: 'MOVE'; x: number } | { type: 'TICK'; dt: number } | { type: 'NEW_GAME'; level: string };

export type SpaceShooterEmitted =
    | { type: 'started'; level: string }
    | { type: 'wave'; wave: number; warden: boolean }
    | { type: 'killed'; kind: EnemyKind; x: number; y: number; points: number }
    | { type: 'struck'; kind: EnemyKind; x: number; y: number }
    | { type: 'hit'; lives: number }
    | { type: 'shielded' }
    | { type: 'picked'; kind: PickupKind }
    | { type: 'over'; won?: boolean; score: number; wave: number };

export type SpaceShooterPhase = 'playing' | 'over';
