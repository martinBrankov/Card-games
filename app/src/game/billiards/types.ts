import type { BallGroup, FoulReason, Player, ShotResult } from './rules';

export interface BilliardsContext {
    level: string;
    turn: Player;
    groups: Record<Player, BallGroup | null>;
    /** Object balls still on the table. */
    onTable: number[];
    breakShot: boolean;
    /** The shooter places the cue ball (after the other's foul). */
    ballInHand: boolean;
    winner: Player | null;
    reason: 'eight' | 'eightEarly' | 'eightFoul' | null;
    shots: number;
    lastFoul: FoulReason | null;
}

export type BilliardsEvent = { type: 'SHOOT' } | { type: 'SETTLED'; result: ShotResult } | { type: 'NEW_GAME'; level: string };

export type BilliardsEmitted =
    | { type: 'started'; level: string }
    | { type: 'turn'; turn: Player; ballInHand: boolean }
    | { type: 'shot'; by: Player }
    | { type: 'settled'; by: Player; pocketed: number[]; foul: FoulReason | null; scratch: boolean; respot8: boolean; groups: Record<Player, BallGroup | null>; keep: boolean }
    | { type: 'groups'; player: BallGroup }
    | { type: 'over'; winner: Player; reason: 'eight' | 'eightEarly' | 'eightFoul' };

export type BilliardsPhase = 'player' | 'bot' | 'rolling' | 'over';
