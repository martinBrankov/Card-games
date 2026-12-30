import type { CardData } from '../../components';
import type { Category, HandScore, PokerRules, Seat } from './rules';

/** The stage of a hand. Players act in table order, starting with the first active seat after the dealer. */
export type Stage = 'bet1' | 'draw' | 'bet2' | 'showdown';

export type BetKind = 'check' | 'bet' | 'call' | 'raise' | 'fold';

/** What a seat may do now: `amount` is what it pays now, `to` its total for the round after paying. */
export interface BetOption {
    kind: BetKind;
    amount: number;
    to: number;
}

export interface BettingState {
    /** What each seat has put in this round. */
    committed: Record<Seat, number>;
    /** The highest total of the round (0 = nobody has bet). */
    currentBet: number;
    raises: number;
    /** Most one seat may put in this round: the smallest balance at its start, rounded down to the step. */
    cap: number;
}

export interface HandResult {
    /** Everybody else folded. */
    byFold: boolean;
    pot: number;
    /** Winners in table order from the dealer's left, with what each takes. */
    winners: Seat[];
    shares: Record<string, number>;
    /** The hands that were compared (empty when `byFold`). */
    shown: Array<{ seat: Seat; cards: CardData[]; score: HandScore }>;
}

export interface PokerContext {
    rules: PokerRules;
    /** A shuffled deck, the last card on top. Tests pass a stacked one. */
    shuffle: () => CardData[];
    /** Source of luck for the bots. */
    random: () => number;
    balances: Record<Seat, number>;
    /** Seats nobody has (a private table with fewer players), in the order of `SEATS`. */
    empty: boolean[];
    /** Seats still in the game (not dropped for lack of chips). */
    inGame: Seat[];
    /** Seats still in this hand (not folded). */
    active: Seat[];
    dealer: Seat;
    handNumber: number;
    hands: Record<Seat, CardData[]>;
    /** What is left to draw from; the last card on top. */
    deck: CardData[];
    /** Swapped-out cards: out of the hand until its end. */
    discards: CardData[];
    pot: number;
    stage: Stage;
    /** Seats that still have to act in this stage, the next one first. */
    pending: Seat[];
    betting: BettingState;
    /** How many cards each seat swapped this hand (null = has not drawn yet). */
    swapped: Record<Seat, number | null>;
    result: HandResult | null;
    /** Set when only one seat is left in the game. */
    gameWinner: Seat | null;
}

/** What the player can do. */
export type PokerEvent =
    | { type: 'BET'; kind: BetKind }
    | { type: 'DRAW'; discard: number[] }
    | { type: 'NEXT_HAND' }
    | { type: 'NEW_GAME' };

/** What the logic announces, so the game can show it. */
export type PokerEmitted =
    | { type: 'handStarted'; dealer: Seat; seats: Seat[]; hands: Record<Seat, CardData[]>; balances: Record<Seat, number>; pot: number }
    | { type: 'stage'; stage: Stage }
    | { type: 'acted'; seat: Seat; kind: BetKind; amount: number; balances: Record<Seat, number>; pot: number }
    | { type: 'drawn'; seat: Seat; count: number; hand: CardData[] }
    | { type: 'handSettled'; result: HandResult; balances: Record<Seat, number> }
    | { type: 'dropped'; seats: Seat[] }
    | { type: 'gameOver'; winner: Seat }
    | { type: 'newGame'; balances: Record<Seat, number> };

/** State tags the game uses to pick which actions to show. */
export type PokerPhase = 'betting' | 'drawing' | 'handOver' | 'gameOver';

export type { Category };
