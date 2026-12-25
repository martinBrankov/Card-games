import type { BallPlace, CueShot } from '../cue-kit/online';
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
    /** At a table of the server: where the balls lie, and the shot that is rolling (offline the game's own world knows). */
    balls?: BallPlace[];
    shot?: CueShot;
}

export type BilliardsEvent = { type: 'SHOOT'; shot?: CueShot } | { type: 'SETTLED'; result: ShotResult; balls?: BallPlace[] } | { type: 'NEW_GAME'; level: string };

export type BilliardsEmitted =
    | { type: 'started'; level: string }
    | { type: 'turn'; turn: Player; ballInHand: boolean }
    | { type: 'shot'; by: Player; shot?: CueShot }
    | { type: 'settled'; by: Player; pocketed: number[]; foul: FoulReason | null; scratch: boolean; respot8: boolean; groups: Record<Player, BallGroup | null>; keep: boolean }
    | { type: 'groups'; player: BallGroup }
    | { type: 'over'; winner: Player; reason: 'eight' | 'eightEarly' | 'eightFoul' };

export type BilliardsPhase = 'player' | 'bot' | 'rolling' | 'over';
