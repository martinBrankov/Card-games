import type { Board } from './rules';

export type ReversiResult = 'won' | 'lost' | 'draw';

export interface ReversiContext {
    level: string;
    board: Board;
    /** Whose turn: 1 = the player (black), 2 = Георги (white). */
    turn: 1 | 2;
    last: number | null;
    result: ReversiResult | null;
    botDelay: number;
    random: () => number;
}

export type ReversiEvent = { type: 'PLAY'; cell: number } | { type: 'NEW_GAME'; level: string };

export type ReversiEmitted =
    | { type: 'started'; level: string }
    | { type: 'played'; cell: number; player: 1 | 2; flipped: number }
    | { type: 'passed'; player: 1 | 2 }
    | { type: 'over'; result: ReversiResult; black: number; white: number };

export type ReversiPhase = 'playerTurn' | 'botTurn' | 'over';
