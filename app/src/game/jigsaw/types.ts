import type { Edges } from './rules';

export interface JigsawContext {
    level: string;
    cols: number;
    rows: number;
    /** The picture's index (0 …). */
    picture: number;
    edges: Edges[];
    placed: boolean[];
    /** Where the loose pieces lie (a new seed = shuffled again). */
    seed: number;
    ghost: boolean;
    hints: number;
    startedAt: number;
    finishedAt: number | null;
    won: boolean;
}

export type JigsawEvent =
    | { type: 'DROP'; piece: number; slot: number }
    | { type: 'HINT' }
    | { type: 'SCATTER' }
    | { type: 'GHOST' }
    | { type: 'NEW_GAME'; level: string; picture?: number };

export type JigsawEmitted =
    | { type: 'started'; level: string; picture: number }
    | { type: 'placed'; piece: number; hinted: boolean }
    | { type: 'missed'; piece: number }
    | { type: 'won'; time: number; hints: number };

export type JigsawPhase = 'playing' | 'won';
