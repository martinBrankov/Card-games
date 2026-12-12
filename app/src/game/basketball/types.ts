export interface BasketballContext {
    level: string;
    score: number;
    made: number;
    shots: number;
    /** Baskets in a row. */
    streak: number;
    /** Seconds left (the clock starts with the first shot). */
    timeLeft: number;
    started: boolean;
    /** A ball is in the air. */
    inFlight: boolean;
    /** The spot of the next shot (x, px). */
    spot: number;
    seed: number;
    over: boolean;
}

export type BasketballEvent =
    | { type: 'THROWN' }
    | { type: 'SHOT'; made: boolean; clean: boolean; far: boolean }
    | { type: 'TICK'; dt: number }
    | { type: 'NEW_GAME'; level: string };

export type BasketballEmitted =
    | { type: 'started'; level: string }
    | { type: 'scored'; points: number; clean: boolean; far: boolean; fire: boolean }
    | { type: 'missed' }
    | { type: 'buzzer' }
    | { type: 'over'; score: number; made: number; shots: number };

export type BasketballPhase = 'playing' | 'over';
