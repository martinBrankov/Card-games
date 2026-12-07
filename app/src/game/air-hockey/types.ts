import type { Side } from './rules';

export interface AirHockeyContext {
    level: string;
    score: Record<Side, number>;
    /** Who serves the next puck (who conceded). */
    serve: Side;
    winner: Side | null;
}

export type AirHockeyEvent = { type: 'GOAL'; scorer: Side } | { type: 'NEW_GAME'; level: string };

export type AirHockeyEmitted =
    | { type: 'started'; level: string }
    | { type: 'goal'; scorer: Side; score: Record<Side, number>; serve: Side }
    | { type: 'over'; winner: Side; score: Record<Side, number> };

export type AirHockeyPhase = 'playing' | 'over';
