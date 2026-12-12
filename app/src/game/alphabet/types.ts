import type { Question } from './rules';

export interface AlphabetContext {
    level: string;
    questions: Question[];
    /** The question on the card. */
    at: number;
    /** Tiles of this question already tapped wrong. */
    tried: number[];
    /** The question's right tile was found; the next comes on ADVANCE. */
    solved: boolean;
    mistakes: number;
    wins: number;
    seed: number;
    done: boolean;
}

export type AlphabetEvent = { type: 'CHOOSE'; index: number } | { type: 'ADVANCE' } | { type: 'NEXT' } | { type: 'NEW_GAME'; level: string };

export type AlphabetEmitted =
    | { type: 'question'; level: string; at: number; of: number; word: number; choices: string[] }
    | { type: 'right'; index: number; word: number }
    | { type: 'wrong'; index: number }
    | { type: 'done'; stars: number };

export type AlphabetPhase = 'playing' | 'done';
