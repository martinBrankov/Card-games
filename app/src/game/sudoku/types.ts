/** One change, kept for „Върни“: the cell's value and every cell's pencil marks before it. */
export interface SudokuUndo {
    cell: number;
    value: number;
    notes: number[];
}

export interface SudokuContext {
    level: string;
    /** The clues (0 = to fill). */
    puzzle: number[];
    solution: number[];
    /** What is on the board now (clues included). */
    values: number[];
    /** Pencil marks per cell, bit d = digit d. */
    notes: number[];
    mistakes: number;
    /** Mistakes that end the game; 0 = no limit. */
    maxMistakes: number;
    hints: number;
    history: SudokuUndo[];
    startedAt: number;
    finishedAt: number | null;
}

export type SudokuEvent =
    | { type: 'PUT'; cell: number; digit: number }
    | { type: 'NOTE'; cell: number; digit: number }
    | { type: 'ERASE'; cell: number }
    | { type: 'HINT'; cell: number | null }
    | { type: 'UNDO' }
    | { type: 'NEW_GAME'; level: string };

export type SudokuEmitted =
    | { type: 'started'; level: string }
    | { type: 'placed'; cell: number; digit: number; correct: boolean }
    /** Rows, columns and boxes that this move completed. */
    | { type: 'completed'; cells: number[] }
    | { type: 'mistake'; cell: number; mistakes: number }
    | { type: 'won'; time: number; mistakes: number; hints: number }
    | { type: 'lost'; mistakes: number };

export type SudokuPhase = 'playing' | 'won' | 'lost';
