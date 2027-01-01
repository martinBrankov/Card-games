import type { Move, PileId, Table } from './rules';

/** What „Върни“ goes back to. */
export interface FreecellSnapshot {
    table: Table;
    moves: number;
}

export interface FreecellContext {
    /** How many free cells the level has (4, 3 or 2). */
    cells: number;
    /** The deal's number (its seed), shown to the player. */
    seed: number;
    /** Counts the deals: a new one flies out. */
    deal: number;
    table: Table;
    moves: number;
    history: FreecellSnapshot[];
    startedAt: number;
    /** The clock of the deal (`Date.now` unless a test gives one). */
    clock: () => number;
    finishedAt: number | null;
    /** Nothing leads anywhere any more. */
    stuck: boolean;
}

/** What the player can do. */
export type FreecellEvent =
    | { type: 'NEW'; cells: number; seed: number }
    /** The same deal again from the start. */
    | { type: 'RESTART' }
    | { type: 'MOVE'; from: PileId; index: number; to: PileId }
    /** A tap on a card: it goes where it fits best. */
    | { type: 'AUTO'; from: PileId; index: number }
    | { type: 'UNDO' }
    | { type: 'HINT' };

/** What the logic announces. */
export type FreecellEmitted =
    | { type: 'dealt' }
    /** `up` = cards that then went up to the foundations by themselves. */
    | { type: 'moved'; move: Move; up: number; toFoundation: boolean }
    | { type: 'refused'; from: PileId; index: number }
    | { type: 'undone' }
    | { type: 'hint'; move: Move | null }
    | { type: 'won'; moves: number; time: number };

export type FreecellPhase = 'playing' | 'stuck' | 'won';
