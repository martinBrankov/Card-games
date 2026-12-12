export interface BlockPuzzleContext {
    level: string;
    /** The board's squares: 0 empty, else a colour index + 1. */
    board: number[];
    /** The three pieces on offer (null = used). */
    tray: (string | null)[];
    seed: number;
    score: number;
    lines: number;
    /** Pieces in a row that cleared lines (0 = the last one did not); points are multiplied by it, up to 5. */
    combo: number;
    moves: number;
    hints: number;
    over: boolean;
}

export type BlockPuzzleEvent =
    | { type: 'PLACE'; slot: number; cell: number }
    | { type: 'HINT' }
    | { type: 'NEW_GAME'; level: string };

export type BlockPuzzleEmitted =
    | { type: 'started'; level: string }
    | { type: 'placed'; slot: number; cells: number[] }
    | { type: 'refused'; slot: number }
    | { type: 'cleared'; rows: number[]; cols: number[]; points: number; combo: number }
    | { type: 'dealt' }
    | { type: 'hinted'; slot: number; cell: number }
    | { type: 'over'; score: number; lines: number };

export type BlockPuzzlePhase = 'playing' | 'over';
