import type { SudokuContext, SudokuEmitted, SudokuEvent, SudokuPhase } from '../sudoku/types';
import type { Cage } from './rules';

/** A sudoku game (the same moves) with its cages. */
export interface KillerContext extends SudokuContext {
    cages: Cage[];
}

export type KillerEvent = SudokuEvent;
export type KillerEmitted = SudokuEmitted;
export type KillerPhase = SudokuPhase;
