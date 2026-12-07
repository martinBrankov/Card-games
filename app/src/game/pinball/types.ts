import type { PinHit } from './rules';

export interface PinballContext {
    score: number;
    best: number;
    /** The ball in play, 1…BALLS. */
    ball: number;
    lit: boolean[];
}

export type PinballEvent = { type: 'LAUNCH' } | { type: 'HIT'; hit: PinHit; index: number } | { type: 'DRAIN' } | { type: 'NEW_GAME' };

export type PinballEmitted =
    | { type: 'started' }
    | { type: 'ready'; ball: number }
    | { type: 'launched' }
    | { type: 'scored'; hit: PinHit; points: number; score: number; lit: boolean[]; bonus: boolean }
    | { type: 'drained'; ball: number; last: boolean }
    | { type: 'over'; score: number; best: number; record: boolean };

export type PinballPhase = 'ready' | 'playing' | 'over';
