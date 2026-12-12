import type { Edges } from './rules';

export interface KidsJigsawContext {
    level: string;
    size: number;
    /** The picture's index (0 …). */
    picture: number;
    edges: Edges[];
    placed: boolean[];
    /** Where the loose pieces lie; the random's seed. */
    seed: number;
    /** Pieces put on a wrong place. */
    misses: number;
    wins: number;
    done: boolean;
}

export type KidsJigsawEvent = { type: 'DROP'; piece: number; slot: number } | { type: 'NEXT' } | { type: 'NEW_GAME'; level: string };

export type KidsJigsawEmitted =
    | { type: 'started'; level: string; picture: number }
    | { type: 'placed'; piece: number }
    | { type: 'missed'; piece: number }
    | { type: 'done'; stars: number };

export type KidsJigsawPhase = 'playing' | 'done';
