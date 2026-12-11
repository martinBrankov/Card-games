import type { CardData } from '../../components';
import type { HandResult, RummyRules, Seat } from './rules';

/** Where the seat on turn is: it draws first, then throws a card (or knocks). */
export type TurnStep = 'draw' | 'discard';

export interface RummyContext {
    rules: RummyRules;
    shuffle: () => CardData[];
    handNumber: number;
    dealer: Seat;
    hands: Record<Seat, CardData[]>;
    /** Face down; its last card is on top. */
    stock: CardData[];
    /** Face up; its last card is on top. */
    discard: CardData[];
    turn: Seat;
    step: TurnStep;
    /** The card just taken from the discard pile (it may not be thrown back at once). */
    taken: CardData | null;
    totals: Record<Seat, number>;
    result: HandResult | null;
    /** The hand ended with the stock used up. */
    void: boolean;
    winner: Seat | null;
}

/** What the player can do. */
export type RummyEvent =
    | { type: 'DRAW'; from: 'stock' | 'discard' }
    | { type: 'DISCARD'; card: CardData }
    | { type: 'KNOCK'; card: CardData }
    | { type: 'NEXT_HAND' }
    | { type: 'NEW_GAME' };

/** What the logic announces. */
export type RummyEmitted =
    | { type: 'dealt'; hands: Record<Seat, CardData[]>; top: CardData; stock: number; handNumber: number }
    | { type: 'drew'; seat: Seat; from: 'stock' | 'discard'; card: CardData }
    | { type: 'discarded'; seat: Seat; card: CardData }
    | { type: 'knocked'; seat: Seat }
    | { type: 'handScored'; result: HandResult; hands: Record<Seat, CardData[]>; totals: Record<Seat, number> }
    | { type: 'handVoid' }
    | { type: 'gameOver'; winner: Seat; totals: Record<Seat, number> }
    | { type: 'newGame' };

export type RummyPhase = 'playing' | 'handOver' | 'gameOver';
