export interface LightsOutContext {
    level: string;
    size: number;
    /** The lights at the start (for „Отначало“) and now. */
    start: boolean[];
    lights: boolean[];
    moves: number;
    /** The fewest presses for the start. */
    fewest: number;
    hints: number;
    won: boolean;
}

export type LightsOutEvent = { type: 'PRESS'; cell: number } | { type: 'HINT' } | { type: 'RESET' } | { type: 'NEW_GAME'; level: string };

export type LightsOutEmitted =
    | { type: 'started'; level: string; size: number; fewest: number }
    | { type: 'pressed'; cell: number; toggled: number[]; lit: number }
    | { type: 'hinted'; cell: number }
    | { type: 'won'; moves: number; fewest: number; hints: number };

export type LightsOutPhase = 'playing' | 'won';
