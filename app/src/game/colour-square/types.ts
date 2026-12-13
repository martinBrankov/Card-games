import type { Position } from './rules';
export interface SquareContext {
    index: number;
    pieces: Position[];
    moves: number;
    hints: number;
    selected: number;
    won: boolean;
}
export type SquareEvent =
    | { type: 'NEW_GAME'; index: number }
    | { type: 'MOVE'; id: number; cells: number[] }
    | { type: 'TURN'; id: number }
    | { type: 'FLIP' }
    | { type: 'HINT' }
    | { type: 'RESET' };
export type SquarePhase = 'playing' | 'won';
