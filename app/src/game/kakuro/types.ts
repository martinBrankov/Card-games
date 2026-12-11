import type { Run } from './rules';

/** One change, kept for „Върни“: the cell's value and every cell's pencil marks before it. */
export interface KakuroUndo {
    cell: number;
    value: number;
    notes: number[];
}

export interface KakuroContext {
    level: string;
    size: number;
    blocks: boolean[];
    runs: Run[];
    /** Digits shown at the start (0 = to fill). */
    givens: number[];
    solution: number[];
    values: number[];
    /** Pencil marks per cell, bit d = digit d. */
    notes: number[];
    mistakes: number;
    maxMistakes: number;
    hints: number;
    history: KakuroUndo[];
    startedAt: number;
    finishedAt: number | null;
}

export type KakuroEvent =
    | { type: 'PUT'; cell: number; digit: number }
    | { type: 'NOTE'; cell: number; digit: number }
    | { type: 'ERASE'; cell: number }
    | { type: 'HINT'; cell: number | null }
    | { type: 'UNDO' }
    | { type: 'NEW_GAME'; level: string };

export type KakuroEmitted =
    | { type: 'started'; level: string; size: number }
    | { type: 'placed'; cell: number; digit: number; correct: boolean }
    /** Runs this move completed. */
    | { type: 'completed'; cells: number[] }
    | { type: 'mistake'; cell: number; mistakes: number }
    | { type: 'won'; time: number; mistakes: number; hints: number }
    | { type: 'lost'; mistakes: number };

export type KakuroPhase = 'playing' | 'won' | 'lost';
