import type { Column } from './rules';

export interface FlappyContext {
    level: string;
    y: number;
    vy: number;
    columns: Column[];
    nextId: number;
    time: number;
    /** Waiting for the first tap. */
    waiting: boolean;
    score: number;
    coins: number;
    seed: number;
    over: boolean;
}

export type FlappyEvent = { type: 'FLAP' } | { type: 'TICK'; dt: number } | { type: 'NEW_GAME'; level: string };

export type FlappyEmitted =
    | { type: 'started'; level: string }
    | { type: 'flap' }
    | { type: 'passed'; score: number }
    | { type: 'coin' }
    | { type: 'crashed'; score: number; coins: number };

export type FlappyPhase = 'playing' | 'over';
