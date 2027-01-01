import type { Move, PileId, Table } from './rules';

/** Draw one card at a time or three. */
export type KlondikeMode = 'one' | 'three';

/** What „Върни“ goes back to. */
export interface KlondikeSnapshot {
    table: Table;
    score: number;
    moves: number;
}

export interface KlondikeContext {
    mode: KlondikeMode;
    seed: number;
    /** Counts the deals: a new one flies out of the stock. */
    deal: number;
    table: Table;
    score: number;
    moves: number;
    history: KlondikeSnapshot[];
    /** When the deal began / was finished (ms, Date.now()). */
    startedAt: number;
    /** The clock of the deal (`Date.now` unless a test gives one). */
    clock: () => number;
    finishedAt: number | null;
    /** Nothing leads anywhere any more. */
    stuck: boolean;
}

/** What the player (and the game's finishing timer) can do. */
export type KlondikeEvent =
    | { type: 'NEW'; mode: KlondikeMode; seed: number }
    | { type: 'DRAW' }
    | { type: 'MOVE'; from: PileId; index: number; to: PileId }
    /** A tap on a card: it goes where it fits best. */
    | { type: 'AUTO'; from: PileId; index: number }
    | { type: 'UNDO' }
    | { type: 'HINT' }
    /** One card more onto a foundation (the rest goes up by itself). */
    | { type: 'FINISH' };

/** What the logic announces. */
export type KlondikeEmitted =
    | { type: 'dealt' }
    | { type: 'drawn'; recycled: boolean }
    | { type: 'moved'; move: Move; flipped: boolean; toFoundation: boolean }
    | { type: 'refused'; from: PileId; index: number }
    | { type: 'undone' }
    | { type: 'hint'; move: Move | 'draw' | null }
    | { type: 'won'; moves: number; score: number; time: number };

export type KlondikePhase = 'playing' | 'stuck' | 'won';
