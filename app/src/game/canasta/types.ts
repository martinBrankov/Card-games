import type { CanastaRules, CCard, Rank, Seat, SeatScore, Table } from './rules';

export interface CanastaContext {
    rules: CanastaRules;
    shuffle: (cards: CCard[]) => CCard[];
    handNumber: number;
    table: Table;
    totals: Record<Seat, number>;
    last: Record<Seat, SeatScore> | null;
    winner: Seat | null;
}

/** What the player can do. */
export type CanastaEvent =
    | { type: 'DRAW_STOCK' }
    | { type: 'TAKE_PILE' }
    | { type: 'MELD'; ids: string[] }
    | { type: 'ADD'; rank: Rank; ids: string[] }
    | { type: 'DISCARD'; id: string }
    | { type: 'NEXT_HAND' }
    | { type: 'NEW_GAME' };

/** What the logic announces. */
export type CanastaEmitted =
    | { type: 'dealt'; handNumber: number }
    | { type: 'drew'; seat: Seat; pile: boolean; count: number }
    | { type: 'melded'; seat: Seat; rank: Rank; canasta: boolean }
    | { type: 'discarded'; seat: Seat; card: CCard }
    | { type: 'refused' }
    | { type: 'handScored'; scores: Record<Seat, SeatScore>; totals: Record<Seat, number>; out: Seat | null }
    | { type: 'gameOver'; winner: Seat; totals: Record<Seat, number> }
    | { type: 'newGame' };

export type CanastaPhase = 'playing' | 'handOver' | 'gameOver';
