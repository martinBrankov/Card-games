import type { Mark } from './rules';

export interface FiveLettersContext {
    level: string;
    tries: number;
    secret: string;
    guesses: { word: string; marks: Mark[] }[];
    /** The guess being typed. */
    entry: string;
    result: 'won' | 'lost' | null;
}

export type FiveLettersEvent =
    | { type: 'KEY'; letter: string }
    | { type: 'BACK' }
    | { type: 'GUESS'; force?: boolean }
    | { type: 'NEW_GAME'; level: string };

export type FiveLettersEmitted =
    | { type: 'started'; level: string; tries: number }
    | { type: 'typed'; entry: string }
    | { type: 'guessed'; word: string; marks: Mark[]; row: number }
    | { type: 'denied'; reason: 'short' | 'unknown'; word: string }
    | { type: 'over'; result: 'won' | 'lost'; secret: string; tries: number };

export type FiveLettersPhase = 'playing' | 'over';
