import type { Dir } from './rules';

export interface SnakeContext {
    level: string;
    /** The snake's squares, head first. */
    snake: number[];
    dir: Dir;
    /** Turns asked for but not made yet (at most two – quick double turns work). */
    turns: Dir[];
    food: number;
    /** A gem and how many steps it still stays, or null. */
    gem: { cell: number; steps: number } | null;
    stones: number[];
    score: number;
    eaten: number;
    seed: number;
    /** Waiting for the first turn before crawling. */
    waiting: boolean;
    over: boolean;
}

export type SnakeEvent = { type: 'TURN'; dir: Dir } | { type: 'TICK' } | { type: 'NEW_GAME'; level: string };

export type SnakeEmitted =
    | { type: 'started'; level: string }
    | { type: 'ate'; gem: boolean; points: number }
    | { type: 'gem' }
    | { type: 'faster'; speed: number }
    | { type: 'crashed'; score: number; eaten: number };

export type SnakePhase = 'playing' | 'over';
