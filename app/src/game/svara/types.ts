import type { CardData } from '../../components';
import type { Category, HandScore, Seat, SvaraRules } from './rules';

/** The stage of a hand: one betting round, then the cards are shown. */
export type Stage = 'bet' | 'showdown';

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
    /** The best seats: one takes the pot; several = a svara (they play again for it). */
    winners: Seat[];
    svara: boolean;
    /** What each winner takes (empty in a svara). */
    shares: Record<string, number>;
    /** The hands that were compared (empty when `byFold`). */
    shown: Array<{ seat: Seat; cards: CardData[]; score: HandScore }>;
}

export interface SvaraContext {
    rules: SvaraRules;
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
    pot: number;
    stage: Stage;
    /** Seats that still have to act, the next one first. */
    pending: Seat[];
    betting: BettingState;
    /** The tied seats of the last hand: the next hand is their svara (no ante, the pot stays). */
    svara: Seat[] | null;
    result: HandResult | null;
    /** Set when only one seat is left in the game. */
    gameWinner: Seat | null;
}

/** What the player can do. */
export type SvaraEvent = { type: 'BET'; kind: BetKind } | { type: 'NEXT_HAND' } | { type: 'NEW_GAME' };

/** What the logic announces, so the game can show it. */
export type SvaraEmitted =
    | { type: 'handStarted'; dealer: Seat; seats: Seat[]; hands: Record<Seat, CardData[]>; balances: Record<Seat, number>; pot: number; svara: boolean }
    | { type: 'acted'; seat: Seat; kind: BetKind; amount: number; balances: Record<Seat, number>; pot: number }
    | { type: 'handSettled'; result: HandResult; balances: Record<Seat, number> }
    | { type: 'dropped'; seats: Seat[] }
    | { type: 'gameOver'; winner: Seat }
    | { type: 'newGame'; balances: Record<Seat, number> };

/** State tags the game uses to pick which actions to show. */
export type SvaraPhase = 'betting' | 'handOver' | 'gameOver';

export type { Category };
