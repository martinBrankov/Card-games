import type { CardData } from '../../components';
import type { Play, Seat, SpadesRules, Team, TeamScore } from './rules';

export interface SpadesContext {
    rules: SpadesRules;
    shuffle: () => CardData[];
    handNumber: number;
    dealer: Seat;
    hands: Record<Seat, CardData[]>;
    /** Bids in order (null = not yet); 0 = nil. */
    bids: Record<Seat, number | null>;
    trick: Play[];
    /** Whose turn it is (to bid / to play). */
    turn: Seat;
    tricksPlayed: number;
    spadesBroken: boolean;
    /** Tricks taken this hand. */
    tricks: Record<Seat, number>;
    totals: Record<Team, number>;
    bags: Record<Team, number>;
    last: Record<Team, TeamScore> | null;
    winner: Team | null;
}

/** What the player can do. */
export type SpadesEvent = { type: 'BID'; tricks: number } | { type: 'PLAY'; card: CardData } | { type: 'NEXT_HAND' } | { type: 'NEW_GAME' };

/** What the logic announces, so the game can show it. */
export type SpadesEmitted =
    | { type: 'dealt'; hands: Record<Seat, CardData[]>; dealer: Seat; handNumber: number }
    | { type: 'bid'; seat: Seat; tricks: number }
    | { type: 'played'; seat: Seat; card: CardData; broke: boolean }
    | { type: 'trickTaken'; winner: Seat; trick: Play[] }
    | { type: 'handScored'; scores: Record<Team, TeamScore>; totals: Record<Team, number> }
    | { type: 'gameOver'; winner: Team; totals: Record<Team, number> }
    | { type: 'newGame' };

export type SpadesPhase = 'bidding' | 'playing' | 'handOver' | 'gameOver';
