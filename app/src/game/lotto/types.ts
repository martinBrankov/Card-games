import type { Prize } from './rules';

export interface LottoContext {
    balance: number;
    bet: number;
    /** The ticket: up to 6 of 1–49 (a round needs all 6). */
    picks: number[];
    /** The 6 main balls of the round under way / the last one. */
    drawn: number[];
    bonus: number | null;
    lastWin: number | null;
    rounds: number;
}

export type LottoEvent =
    | { type: 'TOGGLE'; number: number }
    | { type: 'QUICK'; numbers: number[] }
    | { type: 'CLEAR' }
    /** The game's draw: 6 main balls, then the bonus. */
    | { type: 'PLAY'; drawn: number[] }
    | { type: 'DONE' }
    | { type: 'BET_STEP'; step: number }
    | { type: 'REFILL' };

export type LottoEmitted =
    | { type: 'picked'; picks: number[] }
    | { type: 'played'; picks: number[]; drawn: number[]; bonus: number; bet: number; balance: number }
    | { type: 'paid'; hits: number[]; bonusHit: boolean; prize: Prize | null; win: number; balance: number }
    | { type: 'denied'; reason: 'balance' | 'notSix' | 'full' }
    | { type: 'betChanged'; bet: number }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type LottoPhase = 'picking' | 'drawing' | 'broke';
