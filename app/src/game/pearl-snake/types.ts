import type { PoppedPearl, Run, SnakeMode } from './snake';

export interface PearlSnakeContext {
    mode: SnakeMode;
    /** The game's seed (each track's colours come from it and the track's number). */
    seed: number;
    /** Which track this is (0-based; the tracks come round again, faster). */
    stage: number;
    /** Points of the tracks cleared before this one. */
    total: number;
    run: Run;
}

export type PearlSnakeEvent =
    | { type: 'PLAY'; mode: SnakeMode; seed: number }
    | { type: 'TICK'; dt: number }
    | { type: 'SHOOT'; angle: number }
    | { type: 'SWAP' }
    | { type: 'NEXT' }
    | { type: 'RETRY' };

export type PearlSnakeEmitted =
    | { type: 'stage'; stage: number; track: number }
    | { type: 'shot'; id: number; colour: number }
    | { type: 'inserted'; id: number }
    | { type: 'missed'; id: number }
    | { type: 'impact'; x: number; y: number }
    | { type: 'popped'; pearls: PoppedPearl[]; chain: number; points: number }
    | { type: 'cleared'; bonus: number; score: number }
    | { type: 'reached' }
    | { type: 'lost'; score: number };

export type PearlSnakePhase = 'playing' | 'losing' | 'won' | 'lost';
