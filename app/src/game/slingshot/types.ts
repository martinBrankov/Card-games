import type { Broken } from './rules';

export interface SlingshotContext {
    level: number;
    stones: number;
    jarsLeft: number;
    score: number;
    /** Levels opened (1 = only the first). */
    opened: number;
}

export type SlingshotEvent =
    | { type: 'SHOT' }
    | { type: 'BROKE'; what: Broken }
    | { type: 'SETTLED' }
    | { type: 'NEXT' }
    | { type: 'RETRY' }
    | { type: 'PLAY'; level: number };

export type SlingshotEmitted =
    | { type: 'level'; level: number }
    | { type: 'shot'; stones: number }
    | { type: 'broke'; what: Broken; points: number; score: number; jarsLeft: number }
    | { type: 'won'; level: number; score: number; bonus: number; last: boolean }
    | { type: 'failed'; level: number };

export type SlingshotPhase = 'aiming' | 'flying' | 'won' | 'failed';
