import type { Ball, Side } from './rules';

export interface Paddle {
    x: number;
    y: number;
    /** Its speed (px/s) – the player's adds to his hit. */
    vx: number;
    vy: number;
}

export interface TableTennisContext {
    level: string;
    ball: Ball;
    /** The ball waits at the server's paddle until the serve. */
    waiting: boolean;
    server: Side;
    /** The side that served the game's first point. */
    first: Side;
    /** The last side that hit the ball, and the bounces since. */
    hitBy: Side | null;
    bounces: number;
    /** Hits in this rally. */
    rally: number;
    player: Paddle;
    /** Where the finger wants the player's paddle. */
    target: { x: number; y: number };
    bot: Paddle;
    /** Seconds before the opponent serves (after a point). */
    pause: number;
    /** Points: player, opponent. */
    score: [number, number];
    seed: number;
    winner: Side | null;
    /** At a table of the server: where the other person's bat goes (without it the bot plays that side). */
    rival?: { x: number; y: number } | null;
}

export type TableTennisEvent =
    | { type: 'AIM'; x: number; y: number }
    | { type: 'SERVE' }
    | { type: 'TICK'; dt: number }
    | { type: 'NEW_GAME'; level: string };

export type PointReason = 'out' | 'missed' | 'own';

export type TableTennisEmitted =
    | { type: 'started'; level: string }
    | { type: 'hit'; by: Side }
    | { type: 'bounce' }
    | { type: 'point'; to: Side; reason: PointReason; score: [number, number] }
    | { type: 'over'; winner: Side; score: [number, number] };

export type TableTennisPhase = 'playing' | 'won' | 'lost';
