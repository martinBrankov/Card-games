import type { Hit } from './rules';

export interface ArcheryContext {
    level: string;
    /** The end (0–5). */
    end: number;
    /** The arrows of this end. */
    arrows: Hit[];
    /** Each end's total. */
    ends: number[];
    /** The wind for the next arrow, m/s. */
    wind: number;
    /** The end is shot: its arrows stay on the face until NEXT. */
    endDone: boolean;
    /** Tens and Xs so far (the round's tie-breakers). */
    tens: number;
    xs: number;
    seed: number;
    over: boolean;
}

export type ArcheryEvent =
    | { type: 'SHOOT'; x: number; y: number; draw: number }
    | { type: 'NEXT' }
    | { type: 'NEW_GAME'; level: string };

export type ArcheryEmitted =
    | { type: 'started'; level: string }
    | { type: 'hit'; hit: Hit }
    | { type: 'end'; total: number; end: number }
    | { type: 'over'; total: number; tens: number; xs: number };

export type ArcheryPhase = 'playing' | 'over';
