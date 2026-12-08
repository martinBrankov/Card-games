import type { Direction, Tile, Vanished } from './rules';

export interface SlideMergeContext {
    level: string;
    size: number;
    /** The treasure that wins this level. */
    goal: number;
    tiles: Tile[];
    nextId: number;
    seed: number;
    score: number;
    /** The record of this level before this game. */
    best: number;
    /** Swipes that moved something. */
    moves: number;
    /** The goal was made (the game goes on). */
    reached: boolean;
    over: boolean;
}

export type SlideMergeEvent =
    | { type: 'SWIPE'; direction: Direction }
    | { type: 'NEW_GAME'; level: string; best: number };

export type SlideMergeEmitted =
    | { type: 'started'; level: string; size: number; goal: number; tiles: Tile[] }
    | { type: 'slid'; direction: Direction; tiles: Tile[]; made: number[]; vanished: Vanished[]; points: number; score: number }
    | { type: 'blocked'; direction: Direction }
    | { type: 'reached'; level: number; score: number }
    | { type: 'over'; score: number; best: number; record: boolean };

export type SlideMergePhase = 'playing' | 'over';
