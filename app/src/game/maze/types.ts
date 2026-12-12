export interface MazeContext {
    level: string;
    cols: number;
    rows: number;
    walls: number[];
    goal: number;
    /** The way walked so far (the last cell is where the animal is); going back shortens it. */
    trail: number[];
    /** Steps taken (going back counts too) and the shortest way's steps. */
    steps: number;
    best: number;
    /** Which animal walks (an index in HEROES). */
    hero: number;
    wins: number;
    seed: number;
    done: boolean;
}

export type MazeEvent = { type: 'MOVE'; cell: number } | { type: 'NEXT' } | { type: 'NEW_GAME'; level: string };

export type MazeEmitted =
    | { type: 'started'; level: string }
    | { type: 'moved'; trail: number[]; back: boolean }
    | { type: 'blocked' }
    | { type: 'done'; stars: number };

export type MazePhase = 'playing' | 'done';
