export interface FifteenContext {
    level: string;
    size: number;
    tiles: number[];
    /** Tiles moved so far. */
    moves: number;
    /** From the first slide. */
    startedAt: number | null;
    finishedAt: number | null;
}

export type FifteenEvent = { type: 'SLIDE'; place: number } | { type: 'NEW_GAME'; level: string };

export type FifteenEmitted =
    | { type: 'started'; level: string; size: number; tiles: number[] }
    | { type: 'slid'; moved: number; tiles: number[] }
    | { type: 'blocked'; place: number }
    | { type: 'won'; moves: number; time: number };

export type FifteenPhase = 'playing' | 'won';
