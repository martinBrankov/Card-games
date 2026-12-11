import type { Score } from './rules';

export type BullsCowsResult = 'won' | 'lost';

export interface BullsCowsGuess extends Score {
    guess: string;
}

export interface BullsCowsContext {
    level: string;
    digits: number;
    tries: number;
    secret: string;
    guesses: BullsCowsGuess[];
    /** The guess being typed. */
    entry: string;
    result: BullsCowsResult | null;
    random: () => number;
}

export type BullsCowsEvent =
    | { type: 'KEY'; digit: string }
    | { type: 'BACK' }
    | { type: 'GUESS' }
    | { type: 'NEW_GAME'; level: string };

export type BullsCowsEmitted =
    | { type: 'started'; level: string; digits: number; tries: number }
    | { type: 'typed'; entry: string }
    | { type: 'guessed'; guess: string; bulls: number; cows: number; tries: number }
    | { type: 'denied'; reason: 'short' | 'repeat' }
    | { type: 'over'; result: BullsCowsResult; secret: string; tries: number };

export type BullsCowsPhase = 'playing' | 'over';
