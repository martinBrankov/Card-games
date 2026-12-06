import type { Board } from './rules';

export type GomokuResult = 'won' | 'lost' | 'draw';

export interface GomokuContext {
    level: string;
    board: Board;
    turn: 1 | 2;
    last: number | null;
    line: number[];
    result: GomokuResult | null;
    moves: number;
    botDelay: number;
    random: () => number;
}

export type GomokuEvent = { type: 'PLAY'; cell: number } | { type: 'NEW_GAME'; level: string };

export type GomokuEmitted =
    | { type: 'started'; level: string }
    | { type: 'played'; cell: number; player: 1 | 2 }
    | { type: 'over'; result: GomokuResult; line: number[] };

export type GomokuPhase = 'playerTurn' | 'botTurn' | 'over';
