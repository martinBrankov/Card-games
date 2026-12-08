export interface RouletteContext {
    balance: number;
    /** The chip a tap puts down. */
    chip: number;
    /** Chips on the table: spot → amount (already out of the bank). */
    bets: Record<string, number>;
    /** The bets of the last spin (for „Повтори“). */
    lastBets: Record<string, number>;
    /** The number of the spin under way / the last one. */
    result: number | null;
    lastWin: number | null;
    history: number[];
}

export type RouletteEvent =
    | { type: 'PLACE'; spot: string }
    | { type: 'CHIP_STEP'; step: number }
    | { type: 'CLEAR' }
    | { type: 'REBET' }
    | { type: 'SPIN'; roll: number }
    | { type: 'SETTLED' }
    | { type: 'REFILL' };

export type RouletteEmitted =
    | { type: 'placed'; spot: string; bets: Record<string, number>; balance: number }
    | { type: 'cleared'; balance: number }
    | { type: 'spun'; number: number; stake: number; balance: number }
    | { type: 'paid'; number: number; win: number; stake: number; winners: string[]; balance: number }
    | { type: 'denied'; reason: 'balance' | 'empty' | 'limit' }
    | { type: 'chipChanged'; chip: number }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type RoulettePhase = 'betting' | 'spinning' | 'broke';
