import type { Board } from './rules';

export type TicTacToeResult = 'won' | 'lost' | 'draw';

export interface TicTacToeScore {
    won: number;
    lost: number;
    draw: number;
}

export interface TicTacToeContext {
    level: string;
    board: Board;
    /** Whose move: 1 = the player (X), 2 = the bot (O). */
    turn: 1 | 2;
    /** Who began this game (they take turns from game to game). */
    first: 1 | 2;
    line: number[];
    result: TicTacToeResult | null;
    score: TicTacToeScore;
    botDelay: number;
    random: () => number;
}

export type TicTacToeEvent = { type: 'PLAY'; cell: number } | { type: 'NEW_GAME'; level: string };

export type TicTacToeEmitted =
    | { type: 'started'; level: string; first: 1 | 2 }
    | { type: 'played'; cell: number; mark: 1 | 2 }
    | { type: 'over'; result: TicTacToeResult; line: number[]; score: TicTacToeScore };

export type TicTacToePhase = 'playerTurn' | 'botTurn' | 'over';
