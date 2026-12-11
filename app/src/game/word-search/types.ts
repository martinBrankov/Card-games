import type { Placed } from './rules';

export interface WordSearchContext {
    level: string;
    /** Theme → its words (new grids draw from them). */
    themes: Record<string, readonly string[]>;
    theme: string;
    size: number;
    letters: string[];
    words: Placed[];
    /** Indices of the words found, in the order found. */
    found: number[];
    hints: number;
    startedAt: number;
    finishedAt: number | null;
}

export type WordSearchEvent = { type: 'PICK'; from: number; to: number } | { type: 'HINT' } | { type: 'NEW_GAME'; level: string };

export type WordSearchEmitted =
    | { type: 'started'; level: string; size: number; theme: string }
    | { type: 'found'; index: number; word: string; cells: number[] }
    | { type: 'missed'; word: string }
    | { type: 'hinted'; cell: number; word: string }
    | { type: 'won'; time: number; hints: number };

export type WordSearchPhase = 'playing' | 'won';
