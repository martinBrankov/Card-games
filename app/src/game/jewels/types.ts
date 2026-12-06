import type { GemStage } from '../../components';
import type { Board } from './rules';

export interface JewelsContext {
    level: number;
    target: number;
    movesLeft: number;
    score: number;
    board: Board;
    nextId: number;
    /** Best level reached in this visit. */
    best: number;
}

export type JewelsEvent =
    | { type: 'SWAP'; a: number; b: number }
    /** After a won level. */
    | { type: 'NEXT' }
    /** The same level again. */
    | { type: 'RETRY' }
    /** From level 1. */
    | { type: 'NEW_GAME' };

export type JewelsEmitted =
    | { type: 'started'; board: Board; level: number; target: number; moves: number }
    | { type: 'swapped'; a: number; b: number; stages: GemStage[]; gained: number; chains: number; score: number }
    | { type: 'rejected'; a: number; b: number }
    | { type: 'shuffled'; board: Board }
    | { type: 'won'; level: number; score: number }
    | { type: 'lost'; level: number; score: number };

export type JewelsPhase = 'playing' | 'won' | 'lost';
