import type { PlinkoRisk } from './rules';

export interface PlinkoContext {
    /** Chips in the bank. */
    balance: number;
    bet: number;
    risk: PlinkoRisk;
    /** Balls in the air. */
    inFlight: number;
    lastWin: number | null;
    lastMultiplier: number | null;
    dropped: number;
}

export type PlinkoEvent =
    | { type: 'DROP' }
    | { type: 'LANDED'; slot: number; bet: number; risk: PlinkoRisk }
    | { type: 'BET_STEP'; step: number }
    | { type: 'SET_RISK'; risk: PlinkoRisk }
    | { type: 'REFILL' };

export type PlinkoEmitted =
    | { type: 'dropped'; bet: number; risk: PlinkoRisk; balance: number }
    | { type: 'landed'; slot: number; multiplier: number; bet: number; win: number; balance: number }
    | { type: 'denied'; reason: 'balance' | 'busy' }
    | { type: 'betChanged'; bet: number }
    | { type: 'riskChanged'; risk: PlinkoRisk }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type PlinkoPhase = 'playing' | 'broke';
