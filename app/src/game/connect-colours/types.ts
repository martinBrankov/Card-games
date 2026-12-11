import type { Pair } from './rules';

export interface ConnectColoursContext {
    level: string;
    size: number;
    pairs: Pair[];
    solution: number[][];
    /** Each colour's line, from one of its dots (empty = not drawn). */
    lines: number[][];
    /** The colour being drawn, or −1. */
    active: number;
    /** Lines drawn (strokes). */
    moves: number;
    hints: number;
    won: boolean;
}

export type ConnectColoursEvent =
    | { type: 'DOWN'; cell: number }
    | { type: 'ENTER'; cell: number }
    | { type: 'UP' }
    | { type: 'HINT' }
    | { type: 'CLEAR' }
    | { type: 'NEW_GAME'; level: string };

export type ConnectColoursEmitted =
    | { type: 'started'; level: string; size: number }
    | { type: 'joined'; colour: number }
    | { type: 'cut'; colour: number }
    | { type: 'won'; moves: number; hints: number };

export type ConnectColoursPhase = 'playing' | 'won';
