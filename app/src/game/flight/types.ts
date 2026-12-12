import type { FlightPhaseName } from './server/protocol';

export interface FlightContext {
    balance: number;
    /** The chosen bet and auto cash-out (0 = off). */
    bet: number;
    auto: number;
    /** The room's round and phase as last seen ('waiting' until the first view). */
    round: number;
    phase: FlightPhaseName | 'waiting';
    /** The bet of this round (already out of the bank), null = sitting out. */
    stake: number | null;
    cashedAt: number | null;
    /** A cash-out asked for and not answered yet. */
    cashing: boolean;
    lastWin: number | null;
}

export type FlightEvent =
    | { type: 'BALANCE'; balance: number }
    | { type: 'ROUND'; round: number; phase: FlightPhaseName }
    | { type: 'BET_STEP'; step: number }
    | { type: 'AUTO_STEP'; step: number }
    | { type: 'PLACE' }
    | { type: 'REFUSED' }
    | { type: 'CASHOUT' }
    | { type: 'CASHED'; multiplier: number }
    | { type: 'LATE' }
    | { type: 'REFILL' };

export type FlightEmitted =
    | { type: 'placing'; amount: number; auto: number; balance: number }
    | { type: 'refunded'; amount: number; balance: number }
    | { type: 'cashing' }
    | { type: 'cashed'; multiplier: number; stake: number; win: number; balance: number }
    | { type: 'lost'; stake: number }
    | { type: 'denied'; reason: 'phase' | 'balance' | 'placed' }
    | { type: 'betChanged'; bet: number }
    | { type: 'autoChanged'; auto: number }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type FlightPhase = 'waiting' | 'betting' | 'flying' | 'crashed';
