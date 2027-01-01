import type { Move, SuitCount, Table } from './rules';

/** What „Върни“ goes back to. */
export interface SpiderSnapshot {
    table: Table;
    score: number;
    moves: number;
}

export interface SpiderContext {
    suits: SuitCount;
    seed: number;
    /** Counts the deals: a new one flies out of the stock. */
    deal: number;
    table: Table;
    score: number;
    moves: number;
    history: SpiderSnapshot[];
    startedAt: number;
    /** The clock of the deal (`Date.now` unless a test gives one). */
    clock: () => number;
    finishedAt: number | null;
    /** Nothing leads anywhere any more. */
    stuck: boolean;
}

/** What the player can do. */
export type SpiderEvent =
    | { type: 'NEW'; suits: SuitCount; seed: number }
    /** Ten cards from the stock. */
    | { type: 'DEAL' }
    | { type: 'MOVE'; from: number; index: number; to: number }
    /** A tap on a card: it goes where it fits best. */
    | { type: 'AUTO'; from: number; index: number }
    | { type: 'UNDO' }
    | { type: 'HINT' };

/** What the logic announces. */
export type SpiderEmitted =
    | { type: 'dealt' }
    | { type: 'rowDealt'; runs: number }
    /** The stock cannot deal: `empty` = a column is empty (fill it first), else the stock is used up. */
    | { type: 'noDeal'; empty: boolean }
    | { type: 'moved'; move: Move; runs: number }
    | { type: 'refused'; from: number; index: number }
    | { type: 'undone' }
    | { type: 'hint'; move: Move | 'deal' | null }
    | { type: 'won'; moves: number; score: number; time: number };

export type SpiderPhase = 'playing' | 'stuck' | 'won';
