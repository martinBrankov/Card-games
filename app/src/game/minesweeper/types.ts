export interface MinesContext {
    level: string;
    rows: number;
    cols: number;
    mines: number;
    /** Where the mines are; empty until the first reveal. */
    field: boolean[];
    /** Mines around each cell (with `field`). */
    counts: number[];
    revealed: boolean[];
    flags: boolean[];
    /** The mine that went off. */
    exploded: number | null;
    /** From the first reveal. */
    startedAt: number | null;
    finishedAt: number | null;
}

export type MinesEvent = { type: 'REVEAL'; cell: number } | { type: 'FLAG'; cell: number } | { type: 'NEW_GAME'; level: string };

export type MinesEmitted =
    | { type: 'started'; level: string; rows: number; cols: number; mines: number }
    | { type: 'revealed'; cells: number[] }
    | { type: 'flagged'; cell: number; on: boolean }
    | { type: 'exploded'; cell: number }
    | { type: 'won'; time: number }
    | { type: 'lost' };

export type MinesPhase = 'playing' | 'won' | 'lost';
