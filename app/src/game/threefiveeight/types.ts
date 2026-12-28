import type { CardData, Suit } from '../../components';
import type { Exchange, Play, Seat, ThreeFiveEightRules, Trump } from './rules';

export type DealStep = { to: Seat | 'kitty'; card: CardData };

/** One card given and the card that came back. */
export interface Swap {
    from: Seat;
    to: Seat;
    given: CardData;
    returned: CardData;
}

export interface ThreeFiveEightContext {
    rules: ThreeFiveEightRules;
    shuffle: () => CardData[];
    /** Deal number in the game, from 1. */
    round: number;
    dealer: Seat;
    quotas: Record<Seat, number>;
    hands: Record<Seat, CardData[]>;
    kitty: CardData[];
    dealQueue: DealStep[];
    /** Cards still to give this deal (over → under). */
    exchanges: Exchange[];
    lastSwap: Swap | null;
    /** A swap with the player waits until the player confirms it (CONFIRM). */
    awaitingConfirm: boolean;
    /** Tricks minus quota in the last deal (for the exchanges), null in the first. */
    last: Record<Seat, number> | null;
    /** undefined = not chosen yet. */
    trump: Trump | undefined;
    turn: Seat;
    trick: Play[];
    tricks: Record<Seat, number>;
    lastTrickWinner: Seat | null;
    /** Tricks minus quota, summed over the game. */
    scores: Record<Seat, number>;
    /** This deal's result (tricks minus quota) once it is over. */
    result: Record<Seat, number> | null;
}

/** What the player can do. */
export type ThreeFiveEightEvent =
    | { type: 'GIVE'; card: CardData; to?: Seat }
    | { type: 'TRUMP'; trump: Trump }
    | { type: 'DISCARD'; cards: CardData[] }
    | { type: 'CONFIRM' }
    | { type: 'PLAY'; card: CardData }
    | { type: 'NEXT_HAND' }
    | { type: 'NEW_MATCH' };

/** What the logic announces, so the game can show it. */
export type ThreeFiveEightEmitted =
    | { type: 'shuffled'; dealer: Seat; quotas: Record<Seat, number>; round: number }
    | { type: 'cardDealt'; to: Seat | 'kitty'; card: CardData }
    | { type: 'swapped'; swap: Swap }
    | { type: 'trumpChosen'; seat: Seat; trump: Trump }
    | { type: 'kittyTaken'; seat: Seat; cards: CardData[] }
    | { type: 'discarded'; seat: Seat; cards: CardData[] }
    | { type: 'cardPlayed'; seat: Seat; card: CardData }
    | { type: 'trickTaken'; winner: Seat; cards: CardData[] }
    | { type: 'handEnded'; result: Record<Seat, number>; scores: Record<Seat, number> }
    | { type: 'matchEnded'; winners: Seat[]; scores: Record<Seat, number> }
    | { type: 'tableCleared' };

/** State tags the game uses to pick what to show. */
export type ThreeFiveEightPhase = 'dealing' | 'exchanging' | 'trumping' | 'discarding' | 'playing' | 'handOver' | 'matchOver';

export type { Suit };
