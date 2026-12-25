import type { CardData } from '../../components';
import type { HeartsRules, PassDirection, Play, Seat } from './rules';

export interface HeartsContext {
    rules: HeartsRules;
    /** A shuffled deck. Tests pass a stacked one. */
    shuffle: () => CardData[];
    handNumber: number;
    direction: PassDirection;
    hands: Record<Seat, CardData[]>;
    /** The cards each seat passes (chosen, not yet given); null = not chosen yet. */
    passing: Record<Seat, CardData[] | null>;
    trick: Play[];
    /** Whose turn it is (in a trick) / who leads the next one. */
    turn: Seat;
    tricksPlayed: number;
    heartsBroken: boolean;
    /** Points taken this hand. */
    taken: Record<Seat, number>;
    /** Points of the whole game. */
    totals: Record<Seat, number>;
    /** The last hand's points and who shot the moon. */
    last: { points: Record<Seat, number>; moon: Seat | null } | null;
    winners: Seat[] | null;
}

/** What the player can do. */
export type HeartsEvent = { type: 'PASS'; cards: CardData[] } | { type: 'PLAY'; card: CardData } | { type: 'NEXT_HAND' } | { type: 'NEW_GAME' };

/** What the logic announces, so the game can show it. */
export type HeartsEmitted =
    | { type: 'dealt'; hands: Record<Seat, CardData[]>; direction: PassDirection; handNumber: number }
    /** The cards changed hands: what you gave and got. */
    /** `all`: what every seat gave (at a table of people each sees their own `given` and `received`). */
    | { type: 'passed'; given: CardData[]; received: CardData[]; hands: Record<Seat, CardData[]>; all: Record<Seat, CardData[]> }
    | { type: 'played'; seat: Seat; card: CardData; broke: boolean }
    | { type: 'trickTaken'; winner: Seat; points: number; trick: Play[] }
    | { type: 'handScored'; points: Record<Seat, number>; moon: Seat | null; totals: Record<Seat, number> }
    | { type: 'gameOver'; winners: Seat[]; totals: Record<Seat, number> }
    | { type: 'newGame' };

export type HeartsPhase = 'passing' | 'playing' | 'handOver' | 'gameOver';
