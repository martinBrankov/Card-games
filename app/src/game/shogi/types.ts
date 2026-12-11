import type { Move, ShogiPosition, Side } from './rules';

export type ShogiResult = 'won' | 'lost' | 'draw';

export interface ShogiContext {
    level: string;
    pos: ShogiPosition;
    /** Sente = the player (moves first), gote = Георги. */
    turn: Side;
    last: Move | null;
    plies: number;
    check: boolean;
    result: ShogiResult | null;
    score: { won: number; lost: number };
    botDelay: number;
    random: () => number;
}

export type ShogiEvent = { type: 'MOVE'; move: Move } | { type: 'NEW_GAME'; level: string };

export type ShogiEmitted =
    | { type: 'started'; level: string }
    | { type: 'moved'; side: Side; move: Move; captured: number; check: boolean }
    | { type: 'over'; result: ShogiResult }
    | { type: 'denied' };

export type ShogiPhase = 'playerTurn' | 'botTurn' | 'over';
