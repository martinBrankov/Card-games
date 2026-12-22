import type { Spot, Table } from './rules';

/** What „Върни“ goes back to. */
export interface PyramidSnapshot {
    table: Table;
    moves: number;
}

export interface PyramidContext {
    /** How many times the waste may go back into the stock (99 = always). */
    maxPasses: number;
    seed: number;
    /** Counts the deals: a new one flies out. */
    deal: number;
    table: Table;
    moves: number;
    history: PyramidSnapshot[];
    startedAt: number;
    /** The clock of the deal (`Date.now` unless a test gives one). */
    clock: () => number;
    finishedAt: number | null;
}

/** What the player can do. */
export type PyramidEvent =
    | { type: 'NEW'; maxPasses: number; seed: number }
    | { type: 'DRAW' }
    /** A king alone or two cards that make 13. */
    | { type: 'REMOVE'; spots: Spot[] }
    | { type: 'UNDO' }
    | { type: 'HINT' };

/** What the logic announces. */
export type PyramidEmitted =
    | { type: 'dealt' }
    | { type: 'drawn'; recycled: boolean }
    | { type: 'removed'; spots: Spot[] }
    | { type: 'refused'; spots: Spot[] }
    | { type: 'undone' }
    | { type: 'hint'; move: Spot[] | 'draw' | null }
    | { type: 'stuck' }
    | { type: 'won'; moves: number; time: number };

export type PyramidPhase = 'playing' | 'stuck' | 'won';
