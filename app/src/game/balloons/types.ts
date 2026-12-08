import type { Balloon, Color, Mode } from './rules';

export interface BalloonsContext {
    level: string;
    mode: Mode;
    goal: number;
    /** The colour to pop (mode „color“). */
    target: Color | null;
    /** Popped this round. */
    count: number;
    /** The number to pop next (mode „numbers“). */
    next: number;
    sky: Balloon[];
    nextId: number;
    seed: number;
    mistakes: number;
    /** Rounds finished in this visit. */
    wins: number;
    done: boolean;
}

export type BalloonsEvent =
    | { type: 'SPAWN' }
    | { type: 'TAP'; id: number }
    | { type: 'ESCAPED'; id: number }
    | { type: 'NEXT' }
    | { type: 'NEW_GAME'; level: string };

export type BalloonsEmitted =
    | { type: 'started'; level: string; mode: Mode; goal: number; target: Color | null }
    | { type: 'spawned'; balloon: Balloon }
    | { type: 'popped'; id: number; count: number; goal: number; next: number }
    | { type: 'wrong'; id: number }
    | { type: 'roundDone'; stars: number; wins: number };

export type BalloonsPhase = 'playing' | 'done';
