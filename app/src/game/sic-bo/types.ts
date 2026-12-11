import type { BetId } from './rules';

export interface SicBoContext {
    balance: number;
    unit: number;
    /** The bets on the table: each is staked `unit` on every roll until it is taken off. */
    placed: BetId[];
    lastDice: number[] | null;
    lastWin: number | null;
    rolls: number;
}

export type SicBoEvent = { type: 'TOGGLE'; bet: BetId } | { type: 'CLEAR' } | { type: 'ROLL'; dice: number[] } | { type: 'BET_STEP'; step: number } | { type: 'REFILL' };

export type SicBoEmitted =
    | { type: 'rolled'; dice: number[]; staked: number; returned: number; winners: BetId[]; balance: number }
    | { type: 'denied'; reason: 'noBet' | 'balance' }
    | { type: 'betChanged'; unit: number }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type SicBoPhase = 'betting' | 'broke';
