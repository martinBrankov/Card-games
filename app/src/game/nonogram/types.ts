import type { NonogramMark } from '../../components';

export interface NonogramContext {
    level: string;
    size: number;
    /** The picture's name (null for a pattern). */
    name: string | null;
    solution: boolean[];
    rows: number[][];
    cols: number[][];
    marks: NonogramMark[];
    /** For „Върни“: the marks before each change. */
    history: NonogramMark[][];
    hints: number;
    startedAt: number;
    finishedAt: number | null;
}

export type NonogramEvent =
    | { type: 'MARK'; cells: number[]; mark: NonogramMark }
    | { type: 'HINT' }
    | { type: 'UNDO' }
    | { type: 'NEW_GAME'; level: string };

export type NonogramEmitted =
    | { type: 'started'; level: string; size: number }
    | { type: 'marked'; cells: number[]; mark: NonogramMark }
    | { type: 'hinted'; cell: number }
    | { type: 'won'; time: number; name: string | null; hints: number };

export type NonogramPhase = 'playing' | 'won';
