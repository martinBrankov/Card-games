import type { Placement } from './rules';

export interface TangramContext {
    level: string;
    /** One way to lay the pieces (in `KINDS` order). */
    solution: Placement[];
    /** The quarter-cells of the figure. */
    quarters: number[];
    /** Where the player's pieces lie (in `KINDS` order). */
    pieces: Placement[];
    /** The pieces' lines are shown inside the figure. */
    lines: boolean;
    moves: number;
    hints: number;
    startedAt: number;
    finishedAt: number | null;
    won: boolean;
}

export type TangramEvent =
    | { type: 'MOVE'; piece: number; dx: number; dy: number }
    | { type: 'TURN'; piece: number }
    | { type: 'HINT' }
    | { type: 'RESET' }
    | { type: 'NEW_GAME'; level: string };

export type TangramEmitted =
    | { type: 'started'; level: string }
    | { type: 'moved'; piece: number; inside: boolean }
    | { type: 'turned'; piece: number }
    | { type: 'won'; time: number; moves: number; hints: number };

export type TangramPhase = 'playing' | 'won';
