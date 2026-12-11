import type { Dir, Room } from './rules';

export interface CratesContext {
    level: string;
    /** The room's place among the level's rooms. */
    index: number;
    room: Room;
    crates: number[];
    player: number;
    moves: number;
    pushes: number;
    /** For „Върни“: where things stood before each move. */
    history: { crates: number[]; player: number; moves: number; pushes: number }[];
    hints: number;
    won: boolean;
}

export type CratesEvent =
    | { type: 'MOVE'; dir: Dir }
    | { type: 'WALK'; to: number }
    | { type: 'HINT' }
    | { type: 'UNDO' }
    | { type: 'RESET' }
    | { type: 'NEXT' }
    | { type: 'NEW_GAME'; level: string; index?: number };

export type CratesEmitted =
    | { type: 'started'; level: string; index: number; count: number }
    | { type: 'moved'; dir: Dir; path: number[]; pushed: number | null }
    | { type: 'bumped'; dir: Dir }
    | { type: 'hinted'; dir: Dir }
    | { type: 'stuck' }
    | { type: 'won'; level: string; index: number; moves: number; pushes: number; fewest: number };

export type CratesPhase = 'playing' | 'won';
