import type { CardData, Suit } from '../../components';
import type { Play, SantaseRules, Side } from './rules';

export type DealStep = { kind: 'card'; to: Side; card: CardData } | { kind: 'trump'; card: CardData };

export type HandEndReason = 'reached66' | 'lastTrick' | 'closeFailed';

export interface HandResult {
    winner: Side;
    gamePoints: number;
    reason: HandEndReason;
    points: Record<Side, number>;
}

export interface SantaseContext {
    rules: SantaseRules;
    shuffle: () => CardData[];
    /** Deals this hand; the other side leads first. */
    dealer: Side;
    /** Cards still to show being dealt (the hands are already decided). */
    dealQueue: DealStep[];
    /** Who still draws after the last trick (winner first). */
    drawQueue: Side[];
    hands: Record<Side, CardData[]>;
    /** Face-down talon, the last card on top. */
    stock: CardData[];
    /** The turned-up card under the talon (null once drawn). */
    trump: CardData | null;
    /** Set when a hand starts. */
    trumpSuit: Suit;
    closedBy: Side | null;
    turn: Side;
    trick: Play[];
    points: Record<Side, number>;
    tricks: Record<Side, number>;
    lastTrickWinner: Side | null;
    result: HandResult | null;
    matchPoints: Record<Side, number>;
}

/** What the player can do. */
export type SantaseEvent =
    | { type: 'PLAY'; card: CardData }
    | { type: 'EXCHANGE_TRUMP' }
    | { type: 'CLOSE' }
    | { type: 'NEXT_HAND' }
    | { type: 'NEW_MATCH' };

/** What the logic announces, so the game can show it. */
export type SantaseEmitted =
    | { type: 'shuffled'; deck: CardData[] }
    | { type: 'cardDealt'; to: Side; card: CardData }
    | { type: 'trumpTurned'; card: CardData }
    | { type: 'cardDrawn'; to: Side; card: CardData }
    | { type: 'cardPlayed'; side: Side; card: CardData }
    | { type: 'marriageDeclared'; side: Side; suit: Suit; points: number }
    | { type: 'trumpExchanged'; side: Side; nine: CardData; trump: CardData }
    | { type: 'talonClosed'; side: Side }
    | { type: 'trickTaken'; winner: Side; cards: CardData[]; points: number; lastTrick: boolean }
    | { type: 'handEnded'; result: HandResult; matchPoints: Record<Side, number> }
    | { type: 'matchEnded'; winner: Side; matchPoints: Record<Side, number> }
    | { type: 'tableCleared' };

/** State tags the game uses to pick what to show. */
export type SantasePhase = 'dealing' | 'playing' | 'handOver' | 'matchOver';
