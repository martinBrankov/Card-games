import type { Tile } from './rules';

export interface MahjongRules {
    /** Layout id (layouts.ts). */
    layout: string;
}

export interface MahjongContext {
    rules: MahjongRules;
    /** The tiles still on the table. */
    tiles: Tile[];
    /** Every pair taken, in order (for „undo“). */
    taken: [Tile, Tile][];
    /** How many tiles the deal had. */
    total: number;
    hints: number;
    shuffles: number;
    /** When the game started / was won (ms, Date.now()). */
    startedAt: number;
    finishedAt: number | null;
}

/** What the player can do. */
export type MahjongEvent =
    | { type: 'MATCH'; a: string; b: string }
    | { type: 'UNDO' }
    | { type: 'HINT' }
    | { type: 'SHUFFLE' }
    | { type: 'NEW_GAME' };

/** What the logic announces, so the game can show it. */
export type MahjongEmitted =
    | { type: 'started'; tiles: Tile[] }
    | { type: 'matched'; a: Tile; b: Tile; left: number }
    | { type: 'restored'; a: Tile; b: Tile; left: number }
    | { type: 'hint'; a: string; b: string }
    | { type: 'shuffled'; tiles: Tile[] }
    /** No free pair; `canShuffle` = shuffling can still make the rest clearable (not when matching tiles lie on each other). */
    | { type: 'stuck'; canShuffle: boolean }
    | { type: 'won'; time: number; hints: number; shuffles: number };

/** State tags the game uses to pick what to show. */
export type MahjongPhase = 'playing' | 'stuck' | 'won';
