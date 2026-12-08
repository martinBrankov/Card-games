export interface ScratchContext {
    balance: number;
    /** The price of a ticket. */
    bet: number;
    /** The ticket being scratched / the last one: a symbol per cell. */
    ticket: number[] | null;
    lastWin: number | null;
    tickets: number;
}

export type ScratchEvent =
    | { type: 'BUY'; ticket: number[] }
    | { type: 'DONE' }
    | { type: 'BET_STEP'; step: number }
    | { type: 'REFILL' };

export type ScratchEmitted =
    | { type: 'bought'; ticket: number[]; bet: number; balance: number }
    | { type: 'paid'; symbol: number | null; multiplier: number; win: number; cells: number[]; balance: number }
    | { type: 'denied'; reason: 'balance' }
    | { type: 'betChanged'; bet: number }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type ScratchPhase = 'ready' | 'scratching' | 'broke';
