import type { Stone, Team, Throw, Moving } from './sheet';

export interface CurlingContext {
    level: string;
    /** The end (0 …; an extra end after the fourth when level). */
    end: number;
    /** Points per end: player, bot. */
    ends: [number, number][];
    /** The stones in play this end. */
    stones: Stone[];
    thrown: Record<Team, number>;
    turn: Team;
    hammer: Team;
    /** The bot's next throw, when it is its turn. */
    plan: Throw | null;
    seed: number;
    winner: Team | 'draw' | null;
    /** At a table of the server: the stone on its way. */
    moving?: Moving | null;
}

export type CurlingEvent =
    | { type: 'THROWN'; stones: Stone[] }
    | { type: 'THROW'; throw: Throw; at?: number }
    | { type: 'SWEEP'; on: boolean; frame: number }
    | { type: 'NEW_GAME'; level: string };

export type CurlingEmitted =
    | { type: 'started'; level: string }
    | { type: 'aim'; plan: Throw }
    | { type: 'thrown'; team: Team; throw: Throw }
    | { type: 'sweep'; on: boolean; frame: number }
    | { type: 'end'; team: Team | null; points: number; end: number }
    | { type: 'over'; winner: Team; player: number; bot: number };

export type CurlingPhase = 'playing' | 'won' | 'lost';
