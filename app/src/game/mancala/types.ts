export type MancalaResult = 'won' | 'lost' | 'draw';

export interface MancalaContext {
    level: string;
    board: number[];
    turn: 1 | 2;
    result: MancalaResult | null;
    botDelay: number;
    random: () => number;
}

/** DONE: the game has shown the sowing (the bot waits for it). */
export type MancalaEvent = { type: 'SOW'; pit: number } | { type: 'DONE' } | { type: 'NEW_GAME'; level: string };

export type MancalaEmitted =
    | { type: 'started'; level: string; board: number[] }
    | { type: 'sowed'; player: 1 | 2; pit: number; frames: number[][]; extra: boolean; captured: number }
    | { type: 'over'; result: MancalaResult; you: number; bot: number };

export type MancalaPhase = 'playerTurn' | 'botTurn' | 'sowing' | 'over';
