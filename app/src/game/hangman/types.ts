export interface HangmanContext {
    word: string;
    category: string;
    guessed: string[];
    wrong: number;
    /** Wrong guesses that end the game (the parts of the figure). */
    maxWrong: number;
    /** Words guessed in a row. */
    streak: number;
    wins: number;
    losses: number;
    /** The last words, not to give them again soon. */
    recent: string[];
}

export type HangmanEvent = { type: 'GUESS'; letter: string } | { type: 'NEW_GAME' };

export type HangmanEmitted =
    | { type: 'started'; category: string; length: number }
    | { type: 'hit'; letter: string; count: number }
    | { type: 'miss'; letter: string; wrong: number }
    | { type: 'won'; word: string; streak: number }
    | { type: 'lost'; word: string };

export type HangmanPhase = 'playing' | 'won' | 'lost';
