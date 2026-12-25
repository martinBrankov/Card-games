import type { CannonState, Ground, Impact, Player, Shot } from './battlefield';

/** Who Георги is: his level, or nobody (`two` = two people on one phone). */
export type CannonsMode = 'easy' | 'medium' | 'hard' | 'two';

export interface CannonsContext {
    mode: CannonsMode;
    /** The battlefield's seed (the ground and the winds). */
    seed: number;
    ground: Ground;
    cannons: [CannonState, CannonState];
    /** Each cannon's barrel, as last aimed. */
    aims: [Shot, Shot];
    turn: Player;
    /** The wind of this turn, px/s² (+ = to the right). */
    wind: number;
    /** How far the cannon on turn has driven this turn, px. */
    moved: number;
    /** Shots fired in this battle, and Георги's of them. */
    shots: number;
    botShots: number;
    winner: Player | 'draw' | null;
    /** The shot in the air (the aim is already shaken by the recoil). */
    fired?: Shot;
}

export type CannonsEvent =
    | { type: 'PLAY'; mode: CannonsMode; seed: number }
    | { type: 'AIM'; shot: Shot }
    | { type: 'MOVE'; dir: -1 | 1 }
    | { type: 'FIRE' }
    | { type: 'LANDED'; impact: Impact }
    | { type: 'READY' };

export type CannonsEmitted =
    | { type: 'battle'; mode: CannonsMode }
    | { type: 'moved'; turn: Player; blocked: boolean }
    | { type: 'fired'; turn: Player; shot: Shot }
    | { type: 'blast'; impact: Impact; damage: [number, number] }
    | { type: 'turn'; turn: Player; wind: number }
    | { type: 'over'; winner: Player | 'draw' };

export type CannonsPhase = 'aiming' | 'flying' | 'settling' | 'over';
