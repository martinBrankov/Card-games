import type { Piece } from './rules';

export interface FallingBlocksContext {
    level: string;
    /** The well's squares, row by row: 0 empty, else a colour index + 1. */
    board: number[];
    piece: Piece | null;
    /** The pieces still to come (the first is shown as „next“). */
    queue: string[];
    seed: number;
    score: number;
    lines: number;
    /** The fall speed step (1 …). */
    speed: number;
    over: boolean;
}

export type FallingBlocksEvent =
    | { type: 'LEFT' }
    | { type: 'RIGHT' }
    | { type: 'TURN' }
    | { type: 'DOWN' }
    | { type: 'DROP' }
    | { type: 'TICK' }
    | { type: 'NEW_GAME'; level: string };

export type FallingBlocksEmitted =
    | { type: 'started'; level: string }
    | { type: 'moved' }
    | { type: 'turned' }
    | { type: 'locked'; dropped: number }
    | { type: 'cleared'; rows: number[]; points: number }
    | { type: 'faster'; speed: number }
    | { type: 'over'; score: number; lines: number };

export type FallingBlocksPhase = 'playing' | 'over';
