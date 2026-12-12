import type { Move, Tubes } from './rules';

export interface LiquidSortContext {
    level: string;
    capacity: number;
    /** The tubes as dealt (with the extra tube, once added) – „Отначало“ goes back here. */
    start: Tubes;
    tubes: Tubes;
    /** The tube picked to pour from, or −1. */
    selected: number;
    /** Earlier tube sets (undo). */
    history: Tubes[];
    moves: number;
    hints: number;
    /** The one extra empty tube was added. */
    extra: boolean;
    /** No move left, or the solver found no way from here. */
    stuck: boolean;
    won: boolean;
    /** The rest of the solver's way, valid while the tubes are `planFor` (hints follow it, so they never go in circles). */
    plan: Move[];
    planFor: string;
}

export type LiquidSortEvent =
    | { type: 'TAP'; tube: number }
    | { type: 'UNDO' }
    | { type: 'RESET' }
    | { type: 'HINT' }
    | { type: 'ADD_TUBE' }
    | { type: 'NEW_GAME'; level: string };

export type LiquidSortEmitted =
    | { type: 'started'; level: string }
    | { type: 'selected'; tube: number }
    | { type: 'poured'; from: number; to: number; count: number; colour: number }
    | { type: 'filled'; tube: number }
    | { type: 'refused'; tube: number }
    | { type: 'stuck' }
    | { type: 'won'; moves: number; hints: number };

export type LiquidSortPhase = 'playing' | 'won';
