import type { WheelRisk } from './rules';

export interface WheelContext {
    balance: number;
    bet: number;
    risk: WheelRisk;
    /** The sector of the spin under way / the last one. */
    sector: number | null;
    lastWin: number | null;
    spins: number;
}

export type WheelEvent =
    | { type: 'SPIN'; roll: number }
    | { type: 'SETTLED' }
    | { type: 'BET_STEP'; step: number }
    | { type: 'SET_RISK'; risk: WheelRisk }
    | { type: 'REFILL' };

export type WheelEmitted =
    | { type: 'spun'; sector: number; bet: number; balance: number }
    | { type: 'paid'; sector: number; multiplier: number; win: number; balance: number }
    | { type: 'denied'; reason: 'balance' }
    | { type: 'betChanged'; bet: number }
    | { type: 'riskChanged'; risk: WheelRisk }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type WheelPhase = 'ready' | 'spinning' | 'broke';
