import type { CardData, Suit } from '../../components';
import type { Declaration } from './declarations';
import type { Call, Contract, Play, Seat, Team } from './rules';
import type { HandScore, ScoringRules } from './scoring';

export interface BelotRules extends ScoringRules {
    /** Game points that win the match. */
    target: number;
    /** Pacing in ms. */
    dealDelay: number;
    botDelay: number;
    trickDelay: number;
    redealDelay: number;
}

export interface DealStep {
    to: Seat;
    card: CardData;
}

export interface BelotContext {
    rules: BelotRules;
    shuffle: () => CardData[];
    dealer: Seat;
    /** Cards still to show being dealt (the hands are already decided). */
    dealQueue: DealStep[];
    /** The 12 cards dealt after the bidding (3 each), the last one on top. */
    stock: CardData[];
    hands: Record<Seat, CardData[]>;
    calls: { seat: Seat; call: Call }[];
    contract: Contract | null;
    /** Passes in a row since the last bid / контра. */
    passes: number;
    turn: Seat;
    trick: Play[];
    won: Record<Team, CardData[]>;
    tricks: Record<Team, number>;
    lastTrickWinner: Seat | null;
    declarations: Record<Seat, Declaration[]>;
    belots: Seat[];
    /** Raw points hanging from a tied hand. */
    hanging: number;
    score: HandScore | null;
    matchPoints: Record<Team, number>;
}

/** What the player can do. */
export type BelotEvent = { type: 'BID'; call: Call } | { type: 'PLAY'; card: CardData } | { type: 'NEXT_HAND' } | { type: 'NEW_MATCH' };

/** What the logic announces, so the game can show it. */
export type BelotEmitted =
    | { type: 'shuffled'; deck: CardData[] }
    | { type: 'cardDealt'; to: Seat; card: CardData }
    | { type: 'called'; seat: Seat; call: Call }
    | { type: 'allPassed' }
    | { type: 'contractSet'; contract: Contract }
    | { type: 'declared'; seat: Seat; declarations: Declaration[] }
    | { type: 'belot'; seat: Seat; suit: Suit }
    | { type: 'cardPlayed'; seat: Seat; card: CardData }
    | { type: 'trickTaken'; winner: Seat; team: Team; cards: CardData[]; points: number; last: boolean }
    | { type: 'handEnded'; score: HandScore; matchPoints: Record<Team, number> }
    | { type: 'matchEnded'; winner: Team; matchPoints: Record<Team, number> }
    | { type: 'tableCleared' };

/** State tags the game uses to pick what to show. */
export type BelotPhase = 'dealing' | 'bidding' | 'playing' | 'handOver' | 'matchOver';
