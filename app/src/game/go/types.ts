import type { Board, Stone } from './rules';

export type GoResult = 'won' | 'lost';

export interface GoContext {
    level: string;
    board: Board;
    turn: 1 | 2;
    /** Who began (the black stones): the other side gets the komi. */
    first: 1 | 2;
    /** The position before the other's last move (a move may not bring it back: ko). */
    ko: Board | null;
    last: number | null;
    /** Who passed last, when the move before was a pass. */
    passed: 1 | 2 | null;
    captured: { black: number; white: number };
    result: GoResult | null;
    /** At the end: who owns every point. */
    owner: Stone[] | null;
    final: { black: number; white: number } | null;
    botDelay: number;
    random: () => number;
}

export type GoEvent = { type: 'PLAY'; point: number } | { type: 'PASS' } | { type: 'NEW_GAME'; level: string };

export type GoEmitted =
    | { type: 'started'; level: string }
    | { type: 'played'; point: number; player: 1 | 2; captured: number }
    | { type: 'illegal'; point: number }
    | { type: 'passed'; player: 1 | 2 }
    | { type: 'over'; result: GoResult; black: number; white: number };

export type GoPhase = 'playerTurn' | 'botTurn' | 'over';
