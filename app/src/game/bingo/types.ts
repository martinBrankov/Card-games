import type { BingoCard } from './rules';

export interface BingoContext {
    balance: number;
    /** The bet of one card. */
    bet: number;
    cards: BingoCard[];
    /** The balls of the round under way / the last one (up to its bingo). */
    balls: number[];
    /** The bingo of the round: on which ball, the winning cards and their lines. */
    bingo: { count: number; winners: { card: number; lines: number[][] }[] } | null;
    lastWin: number | null;
    rounds: number;
}

export type BingoEvent =
    | { type: 'DEAL'; cards: BingoCard[] }
    | { type: 'PLAY'; balls: number[] }
    | { type: 'DONE' }
    | { type: 'BET_STEP'; step: number }
    | { type: 'REFILL' };

export type BingoEmitted =
    | { type: 'dealt'; cards: BingoCard[] }
    | { type: 'played'; balls: number[]; bingo: BingoContext['bingo']; stake: number; balance: number }
    | { type: 'paid'; count: number | null; multiplier: number; winners: number; win: number; balance: number }
    | { type: 'denied'; reason: 'balance' }
    | { type: 'betChanged'; bet: number }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type BingoPhase = 'ready' | 'drawing' | 'broke';
