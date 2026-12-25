import type { BallPlace, CueShot } from '../cue-kit/online';
import type { FoulReason, On, Player, ShotResult } from './rules';

export interface SnookerContext {
    level: string;
    turn: Player;
    scores: Record<Player, number>;
    /** Object balls on the table. */
    onTable: number[];
    /** What the player at the table must play. */
    on: On;
    /** Points of the visit at the table now. */
    breakPoints: number;
    /** Each player's highest break of the frame. */
    best: Record<Player, number>;
    /** The cue ball is played from the D (after it went in-off). */
    ballInHand: boolean;
    /** The scores were level after the black: it is back on its spot, the first score or foul wins. */
    respottedBlack: boolean;
    winner: Player | null;
    shots: number;
    lastFoul: FoulReason | null;
    /** At a table of the server: where the balls lie, and the shot that is rolling (offline the game's own world knows). */
    balls?: BallPlace[];
    shot?: CueShot;
}

export type SnookerEvent = { type: 'SHOOT'; shot?: CueShot } | { type: 'SETTLED'; result: ShotResult; balls?: BallPlace[] } | { type: 'NEW_GAME'; level: string };

export type SnookerEmitted =
    | { type: 'started'; level: string; reds: number }
    | { type: 'turn'; turn: Player; on: On; ballInHand: boolean }
    | { type: 'shot'; by: Player; shot?: CueShot }
    | {
          type: 'settled';
          by: Player;
          pocketed: number[];
          foul: FoulReason | null;
          penalty: number;
          points: number;
          /** Colours that go back on their spots. */
          respot: number[];
          scratch: boolean;
          /** The shooter stays at the table. */
          keep: boolean;
          /** A tie after the black: the black goes back on its spot. */
          respottedBlack: boolean;
      }
    | { type: 'over'; winner: Player; scores: Record<Player, number>; best: Record<Player, number> };

export type SnookerPhase = 'player' | 'bot' | 'rolling' | 'over';
