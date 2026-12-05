import type { CardData } from '../../components';
import type { BoardScore, Call, CallRecord, Contract, Play, Seat, Side, Vulnerability } from './rules';

export interface BridgeRules {
    /** Pacing in ms. */
    dealDelay: number;
    botDelay: number;
    trickDelay: number;
}

export interface DealStep {
    to: Seat;
    card: CardData;
}

export interface BridgeContext {
    rules: BridgeRules;
    shuffle: () => CardData[];
    /** Board number (1-based): the deal cycle of duplicate bridge decides the dealer and the zone. */
    board: number;
    dealer: Seat;
    vulnerability: Vulnerability;
    /** Cards still to show being dealt (the hands are already decided). */
    dealQueue: DealStep[];
    hands: Record<Seat, CardData[]>;
    calls: CallRecord[];
    contract: Contract | null;
    turn: Seat;
    trick: Play[];
    /** Tricks won by each side in this deal. */
    tricks: Record<Side, number>;
    /** Every card already played (the bots remember them). */
    played: CardData[];
    /** The dummy's hand is open from the opening lead on. */
    dummyShown: boolean;
    lastTrickWinner: Seat | null;
    score: BoardScore | null;
    /** North–South's total over the boards played since the game was opened. */
    total: number;
}

/** What the player can do. `PLAY` names the seat whose card it is (yours, or the dummy's when you are the declarer). */
export type BridgeEvent =
    | { type: 'BID'; call: Call }
    | { type: 'PLAY'; seat: Seat; card: CardData }
    | { type: 'NEXT_HAND' }
    | { type: 'NEW_GAME' };

/** What the logic announces, so the game can show it. */
export type BridgeEmitted =
    | { type: 'shuffled'; board: number; dealer: Seat; vulnerability: Vulnerability }
    | { type: 'cardDealt'; to: Seat; card: CardData }
    | { type: 'called'; seat: Seat; call: Call }
    | { type: 'passedOut' }
    | { type: 'contractSet'; contract: Contract }
    | { type: 'dummyShown'; seat: Seat; cards: CardData[] }
    | { type: 'cardPlayed'; seat: Seat; card: CardData }
    | { type: 'trickTaken'; winner: Seat; side: Side; cards: CardData[] }
    | { type: 'handEnded'; score: BoardScore; total: number }
    | { type: 'tableCleared' };

/** State tags the game uses to pick what to show. */
export type BridgePhase = 'dealing' | 'bidding' | 'playing' | 'handOver';
