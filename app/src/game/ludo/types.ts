import type { LudoMove } from './rules';

export interface LudoRules {
    /** The seat you play (0 = bottom-left, then clockwise). */
    humanSeat: number;
    /** Bots roll / move this long after the die or the pawn before them has stopped (ms); 0 = at once, for simulations. */
    botDelay: number;
    /** Rolls you get for a 6 when only a 6 can help. */
    tries: number;
}

export interface LudoContext {
    rules: LudoRules;
    /** Seats nobody has (a private table with fewer players). */
    empty: boolean[];
    /** An empty seat has no pieces. pieces[player][piece] = progress (-1 yard, 0 … 39 track, 40 … 43 home). */
    pieces: number[][];
    /** Whose turn it is. */
    turn: number;
    /** The roll waiting to be played, or null before the roll. */
    dice: number | null;
    /** Rolls used this turn while only a 6 could help. */
    tries: number;
    lastMove: LudoMove | null;
    /** What was played last and how long it is seen on the table (ms): the next turn waits for it. */
    shown?: { player: number; ms: number } | null;
    winner: number | null;
}

/** What the player can do. */
export type LudoEvent = { type: 'ROLL' } | { type: 'MOVE'; piece: number } | { type: 'NEW_GAME' };

/** What the logic announces, so the game can show it. */
export type LudoEmitted =
    | { type: 'started'; pieces: number[][]; humanSeat: number }
    | { type: 'rolled'; player: number; value: number; moves: number }
    | { type: 'moved'; move: LudoMove; pieces: number[][] }
    | { type: 'passed'; player: number }
    | { type: 'gameOver'; winner: number; humanSeat: number };

/** State tags the game uses to pick what to show. */
export type LudoPhase = 'playerRoll' | 'playerMove' | 'botTurn' | 'over';
