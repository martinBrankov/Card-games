export interface PairsContext {
    level: string;
    cols: number;
    rows: number;
    /** The picture under each card. */
    faces: number[];
    matched: boolean[];
    /** Cards face up now that are not yet a pair (0–2). */
    open: number[];
    /** Turns of two cards. */
    tries: number;
    seed: number;
    /** Tables finished in this visit. */
    wins: number;
    finished: boolean;
}

export type PairsEvent = { type: 'FLIP'; index: number } | { type: 'CLOSE' } | { type: 'NEW_GAME'; level: string };

export type PairsEmitted =
    | { type: 'started'; level: string; cols: number; rows: number }
    | { type: 'opened'; index: number; face: number }
    | { type: 'matched'; indices: [number, number]; face: number }
    | { type: 'missed'; indices: [number, number] }
    | { type: 'closed'; indices: number[] }
    | { type: 'won'; tries: number; stars: number; wins: number };

export type PairsPhase = 'playing' | 'won';
