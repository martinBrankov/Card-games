import type { Hit } from './rules';

export interface Dart {
    x: number;
    y: number;
    hit: Hit;
}

export interface DartsContext {
    level: string;
    remaining: number;
    /** The score at the start of this visit (a bust goes back to it). */
    visitStart: number;
    /** The darts of this visit on the board. */
    visit: Dart[];
    /** The visit is over (three darts, a bust, or the finish): the board is cleared with the next throw. */
    visitDone: boolean;
    bust: boolean;
    thrown: number;
    seed: number;
    won: boolean;
}

export type DartsEvent =
    | { type: 'THROW'; x: number; y: number }
    | { type: 'NEXT' }
    | { type: 'NEW_GAME'; level: string };

export type DartsEmitted =
    | { type: 'started'; level: string }
    | { type: 'hit'; dart: Dart }
    | { type: 'bust' }
    | { type: 'visit'; points: number }
    | { type: 'won'; thrown: number };

export type DartsPhase = 'playing' | 'won';
