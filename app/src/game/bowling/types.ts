export interface BowlingContext {
    level: string;
    /** Pins down each roll so far. */
    rolls: number[];
    /** The frame (0–9) and the roll in it (0–2). */
    frame: number;
    ball: number;
    /** Which pins stand now (the ones down were swept away). */
    standing: boolean[];
    over: boolean;
}

export type BowlingEvent =
    | { type: 'ROLLED'; down: boolean[] }
    | { type: 'NEW_GAME'; level: string };

export type BowlingEmitted =
    | { type: 'started'; level: string }
    | { type: 'rolled'; count: number; strike: boolean; spare: boolean; frame: number }
    /** All ten pins stand again (a new frame, or a bonus roll after a mark). */
    | { type: 'reset' }
    | { type: 'over'; score: number };

export type BowlingPhase = 'playing' | 'over';
