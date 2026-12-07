export interface MergeContext {
    score: number;
    best: number;
    /** The treasure in the claw and the one after it. */
    current: number;
    next: number;
    seed: number;
    dropped: number;
    merges: number;
    /** The largest level made so far. */
    top: number;
}

export type MergeEvent = { type: 'DROP' } | { type: 'MERGED'; level: number } | { type: 'OVERFLOW' } | { type: 'NEW_GAME'; seed?: number };

export type MergeEmitted =
    | { type: 'started'; current: number; next: number }
    | { type: 'dropped'; level: number; current: number; next: number }
    | { type: 'merged'; level: number; points: number; score: number; record: boolean }
    | { type: 'over'; score: number; best: number; record: boolean };

export type MergePhase = 'playing' | 'over';
