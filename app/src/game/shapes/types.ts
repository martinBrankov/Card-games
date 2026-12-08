import type { Piece, Slot } from './rules';

export interface ShapesContext {
    level: string;
    hint: boolean;
    slots: Slot[];
    pieces: Piece[];
    /** piece id → slot id */
    placed: Record<number, number>;
    /** Pieces tried in a hole of another shape this board. */
    mistakes: number;
    /** Boards finished in this visit. */
    wins: number;
    seed: number;
    done: boolean;
}

export type ShapesEvent = { type: 'DROP'; piece: number; slot: number | null } | { type: 'NEXT' } | { type: 'NEW_GAME'; level: string };

export type ShapesEmitted =
    | { type: 'started'; level: string; slots: Slot[]; pieces: Piece[]; hint: boolean }
    | { type: 'placed'; piece: number; slot: number }
    | { type: 'rejected'; piece: number; wrong: boolean }
    | { type: 'done'; stars: number; wins: number };

export type ShapesPhase = 'playing' | 'done';
