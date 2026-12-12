import type { Question } from './rules';

export interface CountingContext {
    level: string;
    questions: Question[];
    /** The question on the mat. */
    at: number;
    /** Tiles of this question already tapped wrong. */
    tried: number[];
    /** The question's right tile was found; the next comes on ADVANCE. */
    solved: boolean;
    mistakes: number;
    wins: number;
    seed: number;
    done: boolean;
}

export type CountingEvent = { type: 'CHOOSE'; index: number } | { type: 'ADVANCE' } | { type: 'NEXT' } | { type: 'NEW_GAME'; level: string };

export type CountingEmitted =
    | { type: 'question'; level: string; at: number; of: number }
    | { type: 'right'; index: number; count: number }
    | { type: 'wrong'; index: number }
    | { type: 'done'; stars: number };

export type CountingPhase = 'playing' | 'done';
