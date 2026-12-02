import type { Color, Move, Outcome, Position } from './rules';

export interface MorrisRules {
    /** The player plays this colour (white starts). */
    playerColor: Color;
    /** How many plies the bot looks ahead. */
    botDepth: number;
    /** The bot waits at least this long before it moves (ms). */
    botDelay: number;
}

export interface MorrisContext {
    rules: MorrisRules;
    position: Position;
    /** Keys of the positions so far (threefold repetition). */
    history: string[];
    /** Your placement / move that closed a mill, waiting for the piece you take. */
    pending: { from: number | null; to: number } | null;
    lastMove: Move | null;
    result: Outcome | null;
}

/** What the player can do: place (from null) or move, take a piece after a mill, and the rest. */
export type MorrisEvent =
    | { type: 'MOVE'; from: number | null; to: number }
    | { type: 'REMOVE'; at: number }
    | { type: 'RESIGN' }
    | { type: 'OFFER_DRAW' }
    | { type: 'NEW_GAME' };

/** What the logic announces, so the game can show it. */
export type MorrisEmitted =
    | { type: 'started'; position: Position; playerColor: Color }
    | { type: 'moved'; color: Color; from: number | null; to: number; mill: boolean; by: 'player' | 'bot' }
    | { type: 'removed'; color: Color; at: number; by: 'player' | 'bot' }
    | { type: 'drawDeclined' }
    | { type: 'gameOver'; result: Outcome; playerColor: Color };

/** State tags the game uses to pick what to show. */
export type MorrisPhase = 'playerTurn' | 'playerRemove' | 'botTurn' | 'over';
