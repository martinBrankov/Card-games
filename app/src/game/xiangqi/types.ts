import type { Board, Move, Side } from './rules';

export type XiangqiResult = 'won' | 'lost' | 'draw';

export interface XiangqiContext {
    level: string;
    board: Board;
    /** Red = the player (moves first), black = Георги. */
    turn: Side;
    last: Move | null;
    plies: number;
    /** Plies since the last capture. */
    quiet: number;
    check: boolean;
    result: XiangqiResult | null;
    reason: 'mate' | 'stalemate' | 'limit' | null;
    score: { won: number; lost: number };
    botDelay: number;
    random: () => number;
}

export type XiangqiEvent = { type: 'MOVE'; from: number; to: number } | { type: 'NEW_GAME'; level: string };

export type XiangqiEmitted =
    | { type: 'started'; level: string }
    | { type: 'moved'; side: Side; from: number; to: number; captured: number; check: boolean }
    | { type: 'over'; result: XiangqiResult; reason: 'mate' | 'stalemate' | 'limit' }
    | { type: 'denied' };

export type XiangqiPhase = 'playerTurn' | 'botTurn' | 'over';
