export interface KenoContext {
    balance: number;
    bet: number;
    /** The player's numbers (1–10 of 1–80). */
    picks: number[];
    /** The 20 numbers of the round under way / the last one. */
    drawn: number[];
    lastWin: number | null;
    rounds: number;
}

export type KenoEvent =
    | { type: 'TOGGLE'; number: number }
    | { type: 'QUICK'; numbers: number[] }
    | { type: 'CLEAR' }
    | { type: 'PLAY'; drawn: number[] }
    | { type: 'DONE' }
    | { type: 'BET_STEP'; step: number }
    | { type: 'REFILL' };

export type KenoEmitted =
    | { type: 'picked'; picks: number[] }
    | { type: 'played'; picks: number[]; drawn: number[]; bet: number; balance: number }
    | { type: 'paid'; hits: number[]; picks: number; multiplier: number; win: number; balance: number }
    | { type: 'denied'; reason: 'balance' | 'noPicks' | 'full' }
    | { type: 'betChanged'; bet: number }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type KenoPhase = 'picking' | 'drawing' | 'broke';
