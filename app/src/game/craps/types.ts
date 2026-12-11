import type { BetKind, BetResult, Stakes } from './rules';

export interface CrapsContext {
    balance: number;
    /** The stake of one bet. */
    unit: number;
    /** Stakes on the line bets (on the table until they are settled). */
    stakes: Stakes;
    /** The field bet is placed again on every roll while this is on. */
    fieldOn: boolean;
    point: number | null;
    lastRoll: [number, number] | null;
    rolls: number;
}

export type CrapsEvent = { type: 'TOGGLE'; bet: BetKind } | { type: 'ROLL'; dice: [number, number] } | { type: 'BET_STEP'; step: number } | { type: 'REFILL' };

export type CrapsEmitted =
    | { type: 'rolled'; dice: [number, number]; sum: number; results: BetResult[]; point: number | null; pointSet: boolean; balance: number }
    | { type: 'toggled'; bet: BetKind; on: boolean }
    | { type: 'denied'; reason: 'noBet' | 'balance' | 'locked' }
    | { type: 'betChanged'; unit: number }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type CrapsPhase = 'comeOut' | 'point' | 'broke';
