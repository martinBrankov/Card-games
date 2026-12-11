import type { Board } from './rules';

export type ConnectFourResult = 'won' | 'lost' | 'draw';

export interface ConnectFourScore {
    won: number;
    lost: number;
    draw: number;
}

export interface ConnectFourContext {
    level: string;
    board: Board;
    /** Whose move: 1 = the player (gold), 2 = the bot (red). */
    turn: 1 | 2;
    /** Who began this game (they take turns from game to game). */
    first: 1 | 2;
    /** The place of the last disc. */
    last: number | null;
    line: number[];
    result: ConnectFourResult | null;
    score: ConnectFourScore;
    botDelay: number;
    random: () => number;
}

export type ConnectFourEvent = { type: 'PLAY'; column: number } | { type: 'NEW_GAME'; level: string };

export type ConnectFourEmitted =
    | { type: 'started'; level: string; first: 1 | 2 }
    | { type: 'played'; column: number; cell: number; disc: 1 | 2 }
    | { type: 'over'; result: ConnectFourResult; line: number[]; score: ConnectFourScore };

export type ConnectFourPhase = 'playerTurn' | 'botTurn' | 'over';
