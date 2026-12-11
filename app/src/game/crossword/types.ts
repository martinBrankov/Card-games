import type { Entry } from './rules';

export interface CrosswordContext {
    level: string;
    size: number;
    solution: (string | null)[];
    entries: Entry[];
    /** What the player has written in every square ('' = nothing). */
    letters: string[];
    /** Squares shown wrong by the last check (until written again). */
    wrong: number[];
    /** Squares given by hints. */
    given: number[];
    hints: number;
    startedAt: number;
    finishedAt: number | null;
}

export type CrosswordEvent =
    | { type: 'TYPE'; cell: number; letter: string }
    | { type: 'ERASE'; cell: number }
    | { type: 'REVEAL'; cells: number[] }
    | { type: 'CHECK' }
    | { type: 'NEW_GAME'; level: string };

export type CrosswordEmitted =
    | { type: 'started'; level: string; size: number }
    | { type: 'typed'; cell: number }
    | { type: 'wordDone'; cells: number[] }
    | { type: 'revealed'; cell: number }
    | { type: 'checked'; wrong: number }
    | { type: 'won'; time: number; hints: number };

export type CrosswordPhase = 'playing' | 'won';
