export interface LaddersContext {
    /** Squares of the player (0) and Георги (1); 0 = not on the board yet. */
    squares: [number, number];
    /** 0 = the player, 1 = Георги. */
    turn: 0 | 1;
    lastRoll: number | null;
    winner: 0 | 1 | null;
    botDelay: number;
    random: () => number;
}

/** DONE: the game has shown the move (the next turn waits for it). */
export type LaddersEvent = { type: 'ROLL' } | { type: 'MOVE'; square: number } | { type: 'DONE' } | { type: 'NEW_GAME' };

export type LaddersEmitted =
    | { type: 'started' }
    | { type: 'rolled'; who: 0 | 1; value: number }
    | { type: 'moved'; who: 0 | 1; path: number[]; ride: number | null; to: number; again: boolean }
    | { type: 'won'; who: 0 | 1 };

export type LaddersPhase = 'playerTurn' | 'botTurn' | 'choosing' | 'waiting' | 'moving' | 'over';
