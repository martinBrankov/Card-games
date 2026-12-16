export interface CasinoMinesContext {
    balance: number;
    bet: number;
    /** How many mines a round has (the level). */
    size: number;
    mineCount: number;
    /** Where the mines are this round (hidden from the screen until the end). */
    mines: number[];
    opened: number[];
    /** The mine that went off (null = none). */
    hit: number | null;
    /** The round goes on. */
    playing: boolean;
    lastWin: number | null;
}

export type CasinoMinesEvent = { type: 'START'; mines: number[] } | { type: 'OPEN'; index: number } | { type: 'CASH' } | { type: 'BET_STEP'; step: number } | { type: 'SET_MINES'; count: number; size?: number } | { type: 'REFILL' };

export type CasinoMinesEmitted =
    | { type: 'started'; balance: number }
    | { type: 'opened'; index: number; safe: number; multiplier: number }
    | { type: 'exploded'; index: number; mines: number[] }
    | { type: 'cashed'; win: number; balance: number; mines: number[]; cleared: boolean }
    | { type: 'denied' }
    | { type: 'betChanged'; bet: number }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type CasinoMinesPhase = 'idle' | 'playing' | 'broke';
