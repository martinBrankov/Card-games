import type { Outcome, Point } from './rules';

export type Turn = 'shoot' | 'keep';

/** The bot's kick waiting for the player's dive. */
export interface Plan {
    ball: Point;
    flight: number;
    /** Which way his run-up leans (a hint, not always true on the harder levels): −1 left, 1 right. */
    lean: number;
}

export interface PenaltiesContext {
    level: string;
    turn: Turn;
    /** Kicks scored (true) or not, in order. */
    player: boolean[];
    bot: boolean[];
    plan: Plan | null;
    /** The last kick is shown: waiting for NEXT. */
    shown: boolean;
    seed: number;
    winner: 'player' | 'bot' | null;
}

export type PenaltiesEvent =
    | { type: 'SHOOT'; x: number; y: number; power: number }
    | { type: 'DIVE'; x: number; y: number; start: number }
    | { type: 'NO_DIVE' }
    | { type: 'NEXT' }
    | { type: 'NEW_GAME'; level: string };

export type PenaltiesEmitted =
    | { type: 'started'; level: string }
    | { type: 'kick'; by: 'player' | 'bot'; ball: Point; keeper: Point; flight: number; outcome: Outcome }
    | { type: 'aim'; plan: Plan }
    | { type: 'over'; winner: 'player' | 'bot'; player: number; bot: number };

export type PenaltiesPhase = 'playing' | 'won' | 'lost';
