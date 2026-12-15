import type { FlightPhaseName } from './server/protocol';

export interface PlaneBet {
    stake: number;
    auto: number;
    cashedAt: number | null;
    crashedAt: number | null;
    cashing: boolean;
}

export interface FlightContext {
    balance: number;
    /** The chosen bet and auto cash-out (0 = off). */
    bet: number;
    auto: number;
    /** The room's round and phase as last seen ('waiting' until the first view). */
    round: number;
    phase: FlightPhaseName | 'waiting';
    planes: (PlaneBet | null)[];
    lastWin: number | null;
}

export type FlightEvent =
    | { type: 'RESET_SETTINGS' }
    | { type: 'BALANCE'; balance: number }
    | { type: 'ROUND'; round: number; phase: FlightPhaseName }
    | { type: 'BET_STEP'; step: number }
    | { type: 'AUTO_STEP'; step: number }
    | { type: 'PLACE'; slot?: number }
    | { type: 'REFUSED'; slot?: number; round?: number }
    | { type: 'CASHOUT'; slot?: number }
    | { type: 'CASHED'; slot?: number; round?: number; multiplier: number }
    | { type: 'LATE'; slot?: number; round?: number }
    | { type: 'FELL'; slot: number; round: number; multiplier: number }
    | { type: 'REFILL' };

export type FlightEmitted =
    | { type: 'placing'; slot: number; round: number; amount: number; auto: number; balance: number }
    | { type: 'refunded'; slot: number; round: number; amount: number; balance: number }
    | { type: 'cashing'; slot: number; round: number }
    | { type: 'cashed'; slot: number; round: number; multiplier: number; stake: number; win: number; balance: number }
    | { type: 'lost'; slot: number; round: number; stake: number }
    | { type: 'denied'; reason: 'phase' | 'balance' | 'placed' }
    | { type: 'betChanged'; bet: number }
    | { type: 'autoChanged'; auto: number }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type FlightPhase = 'waiting' | 'betting' | 'flying' | 'crashed';
