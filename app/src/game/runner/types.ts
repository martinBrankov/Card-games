import type { ItemKind, ObstacleKind } from './rules';

export interface Obstacle {
    id: number;
    kind: ObstacleKind;
    /** Left edge, px in the field. */
    x: number;
    passed: boolean;
}

export interface Item {
    id: number;
    kind: ItemKind;
    x: number;
    /** Its middle's height. */
    y: number;
}

export interface RunnerContext {
    level: string;
    /** The fox's feet (y) and vertical speed; on the ground or not; the air jump used. */
    y: number;
    vy: number;
    grounded: boolean;
    airJump: boolean;
    /** Seconds of ducking left; a slide down in the air ducks on landing. */
    duck: number;
    slideSince: number;
    duckOnLanding: boolean;
    speed: number;
    /** Pixels run. */
    distance: number;
    stage: number;
    /** Time left in the automatic capture at a kilometre marker. */
    catchLeft: number;
    obstacles: Obstacle[];
    items: Item[];
    /** Pixels to run until the next obstacle comes in at the right edge. */
    nextIn: number;
    /** How many obstacles came so far (for the branches' turn). */
    count: number;
    hearts: number;
    safe: number;
    coins: number;
    time: number;
    /** Waiting for the first tap. */
    waiting: boolean;
    seed: number;
    nextId: number;
    over: boolean;
}

export type RunnerEvent = { type: 'CONTINUE' } | { type: 'JUMP' } | { type: 'DUCK' } | { type: 'TICK'; dt: number } | { type: 'NEW_GAME'; level: string };

export type RunnerEmitted =
    | { type: 'started'; level: string }
    | { type: 'jumped'; air: boolean }
    | { type: 'ducked' }
    | { type: 'picked'; kind: ItemKind; x: number; y: number }
    | { type: 'hit'; hearts: number; kind: ObstacleKind }
    | { type: 'over'; score: number; metres: number };

export type RunnerPhase = 'playing' | 'complete' | 'over';
