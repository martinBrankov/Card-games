import type { Board, Side } from './rules';

export type HalmaResult = 'won' | 'lost' | 'draw';

export interface HalmaContext {
    level: string;
    board: Board;
    turn: Side;
    /** Who began this game (they take turns from game to game). */
    first: Side;
    /** The last move's path (from, …, to). */
    lastPath: number[];
    moves: number;
    result: HalmaResult | null;
    score: { won: number; lost: number };
    botDelay: number;
    random: () => number;
}

export type HalmaEvent = { type: 'MOVE'; from: number; to: number } | { type: 'NEW_GAME'; level: string };

export type HalmaEmitted =
    | { type: 'started'; level: string; first: Side }
    | { type: 'moved'; side: Side; path: number[]; jumps: number }
    | { type: 'over'; result: HalmaResult }
    | { type: 'denied' };

export type HalmaPhase = 'playerTurn' | 'botTurn' | 'over';
