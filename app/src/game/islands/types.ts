import type { Edge, Island } from './rules';

export type Dir = 'up' | 'down' | 'left' | 'right';

export interface IslandsContext {
    level: string;
    size: number;
    islands: Island[];
    edges: Edge[];
    crossings: number[][];
    solution: number[];
    /** Bridges the player built on each edge (0–2). */
    bridges: number[];
    /** The island picked (a second tap on a neighbour builds), or −1. */
    selected: number;
    history: number[][];
    moves: number;
    hints: number;
    startedAt: number;
    finishedAt: number | null;
    won: boolean;
}

export type IslandsEvent =
    | { type: 'TAP'; cell: number }
    | { type: 'SWIPE'; cell: number; dir: Dir }
    | { type: 'UNDO' }
    | { type: 'RESET' }
    | { type: 'HINT' }
    | { type: 'NEW_GAME'; level: string };

export type IslandsEmitted =
    | { type: 'started'; level: string }
    | { type: 'built'; edge: number; bridges: number }
    | { type: 'blocked'; edge: number }
    | { type: 'won'; time: number; moves: number; hints: number };

export type IslandsPhase = 'playing' | 'won';
