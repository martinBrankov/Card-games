import type { Ball, Brick, Capsule, CapsuleKind } from './rules';

export interface BricksContext {
    level: string;
    /** The stage (0 …; after the last they come round again, faster). */
    stage: number;
    bricks: Brick[];
    ball: Ball;
    /** The paddle's middle and where the finger wants it. */
    paddle: number;
    target: number;
    capsules: Capsule[];
    /** Capsules dropped so far (their numbers). */
    drops: number;
    /** Seconds left of a wide paddle / a slow ball. */
    wide: number;
    slow: number;
    speed: number;
    lives: number;
    score: number;
    seed: number;
    /** Between stages: waiting for the next one. */
    cleared: boolean;
    over: boolean;
}

export type BricksEvent =
    | { type: 'AIM'; x: number }
    | { type: 'LAUNCH' }
    | { type: 'TICK'; dt: number }
    | { type: 'NEXT' }
    | { type: 'NEW_GAME'; level: string };

export type BricksEmitted =
    | { type: 'started'; level: string; stage: number }
    | { type: 'launched' }
    | { type: 'bounced'; on: 'wall' | 'paddle' | 'steel' }
    | { type: 'hit'; index: number; broken: boolean; x: number; y: number }
    | { type: 'dropped'; kind: CapsuleKind }
    | { type: 'caught'; kind: CapsuleKind }
    | { type: 'lost'; lives: number }
    | { type: 'cleared'; stage: number; bonus: number }
    | { type: 'over'; score: number; stage: number };

export type BricksPhase = 'playing' | 'cleared' | 'over';
