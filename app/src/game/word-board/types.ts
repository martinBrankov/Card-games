import type { Board, Fault, Placement, Side } from './rules';

export type WordBoardResult = 'won' | 'lost' | 'draw';

export interface WordBoardContext {
    level: string;
    board: Board;
    racks: Record<Side, string[]>;
    bag: string[];
    scores: Record<Side, number>;
    turn: Side;
    /** Scoreless turns in a row. */
    scoreless: number;
    /** The squares of the last word laid. */
    last: number[];
    result: WordBoardResult | null;
    botDelay: number;
    random: () => number;
}

export type WordBoardEvent =
    | { type: 'PLAY'; placements: Placement[]; force?: boolean }
    | { type: 'EXCHANGE' }
    | { type: 'PASS' }
    | { type: 'NEW_GAME'; level: string };

export type WordBoardEmitted =
    | { type: 'started'; level: string }
    | { type: 'played'; side: Side; words: { word: string; score: number }[]; score: number; bingo: boolean }
    | { type: 'denied'; fault: Fault | 'rack' | 'unknown'; unknown: string[] }
    | { type: 'exchanged'; side: Side }
    | { type: 'passed'; side: Side }
    | { type: 'over'; result: WordBoardResult; scores: Record<Side, number> };

export type WordBoardPhase = 'playerTurn' | 'botTurn' | 'over';
