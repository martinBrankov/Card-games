import type { Color, Move, Outcome, Piece, Position } from './rules';

export interface ChessRules {
    /** Time for each move, ms (1 minute): the clock starts again after every move; running out loses. */
    time: number;
    /** The player plays this colour (white starts). */
    playerColor: Color;
    /** How many moves (plies) the bot looks ahead. */
    botDepth: number;
    /** The bot waits at least this long before it moves (ms). */
    botDelay: number;
}

export interface ChessContext {
    rules: ChessRules;
    position: Position;
    /** Keys of the positions so far (threefold repetition). */
    history: string[];
    moves: Move[];
    lastMove: Move | null;
    /** Pieces taken by white / by black. */
    captured: Record<Color, Piece[]>;
    /** Thinking time left (ms) when the side's turn began. */
    clocks: Record<Color, number>;
    /** Date.now() when the current turn began. */
    turnStartedAt: number;
    result: Outcome | null;
}

/** What the player can do. */
export type ChessEvent =
    | { type: 'MOVE'; from: number; to: number }
    | { type: 'RESIGN' }
    | { type: 'OFFER_DRAW' }
    | { type: 'NEW_GAME' };

/** What the logic announces, so the game can show it. */
export type ChessEmitted =
    | { type: 'started'; position: Position; playerColor: Color }
    | { type: 'moved'; move: Move; position: Position; check: boolean; by: 'player' | 'bot' }
    | { type: 'drawDeclined' }
    | { type: 'gameOver'; result: Outcome; playerColor: Color };

/** State tags the game uses to pick what to show. */
export type ChessPhase = 'playerTurn' | 'botTurn' | 'over';
