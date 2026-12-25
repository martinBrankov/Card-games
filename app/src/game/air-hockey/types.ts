import type { Side } from './rules';

export interface AirHockeyContext {
    level: string;
    score: Record<Side, number>;
    /** Who serves the next puck (who conceded). */
    serve: Side;
    winner: Side | null;
    /** At a table of the server: the ice as it is there. */
    ice?: Ice;
}

/** The puck (x, y and speed), the other player's mallet; `paused`: a goal was just scored. */
export interface Ice {
    puck: [number, number, number, number];
    bot: [number, number];
    paused: boolean;
}

export type AirHockeyEvent = { type: 'AIM'; x: number; y: number } | { type: 'GOAL'; scorer: Side } | { type: 'NEW_GAME'; level: string };

export type AirHockeyEmitted =
    | { type: 'started'; level: string }
    | { type: 'hit' }
    | { type: 'goal'; scorer: Side; score: Record<Side, number>; serve: Side }
    | { type: 'over'; winner: Side; score: Record<Side, number> };

export type AirHockeyPhase = 'playing' | 'over';
