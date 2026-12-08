import type { LineWin } from './rules';

export interface SlotsContext {
    balance: number;
    /** The whole bet of a spin (split over the lines). */
    bet: number;
    /** Paylines in play (1, 5 or 10). */
    lines: number;
    grid: number[][];
    wins: LineWin[];
    lastWin: number | null;
    spins: number;
}

export type SlotsEvent =
    | { type: 'SPIN'; stops: number[] }
    | { type: 'SETTLED' }
    | { type: 'BET_STEP'; step: number }
    | { type: 'SET_LINES'; lines: number }
    | { type: 'REFILL' };

export type SlotsEmitted =
    | { type: 'spun'; grid: number[][]; bet: number; balance: number }
    | { type: 'paid'; wins: LineWin[]; lineBet: number; win: number; balance: number }
    | { type: 'denied'; reason: 'balance' }
    | { type: 'betChanged'; bet: number }
    | { type: 'linesChanged'; lines: number }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type SlotsPhase = 'ready' | 'spinning' | 'broke';
