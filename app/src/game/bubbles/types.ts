import type { Board } from './rules';

export interface BubblesContext {
    level: string;
    board: Board;
    /** Row shift (flips for every row pushed in). */
    parity: number;
    /** The bubble in the cannon and the next one (colours). */
    current: number;
    next: number;
    /** Shots in a row that popped nothing. */
    misses: number;
    seed: number;
    score: number;
    shots: number;
    won: boolean;
    over: boolean;
}

export type BubblesEvent =
    | { type: 'SHOOT'; angle: number }
    | { type: 'SWAP' }
    | { type: 'NEW_GAME'; level: string };

/** A bubble that popped or fell: where it was (units) and its colour. */
export interface Gone {
    x: number;
    y: number;
    colour: number;
}

export type BubblesEmitted =
    | { type: 'started'; level: string }
    | { type: 'shot'; path: [number, number][]; colour: number; popped: Gone[]; dropped: Gone[]; pushed: boolean; points: number }
    | { type: 'swapped' }
    | { type: 'won'; score: number; shots: number }
    | { type: 'over'; score: number };

export type BubblesPhase = 'playing' | 'won' | 'over';
