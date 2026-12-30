import type { CardData } from '../../components';
import type { Seat } from './rules';

/** What is going on at the table. */
export type BlackPeterPhase = 'humanTurn' | 'botTurn' | 'settling' | 'gameOver';

export interface BlackPeterContext {
    /** Shuffled 25-card deck source; tests pass a stacked one. */
    shuffle: () => CardData[];
    /** Bot choices: 0 ≤ random() < 1. */
    random: () => number;
    /** Seats nobody has (a private table with fewer players). */
    empty: boolean[];
    /** One hand per seat (0 = you, 1 – 3 the bots left to right). */
    hands: CardData[][];
    /** Pairs laid down so far. */
    discarded: CardData[];
    /** Whose turn it is to draw. */
    turn: Seat;
    /** Who the card is drawn from (the next seat with cards), null when nobody can draw. */
    donor: Seat | null;
    /** Who holds Black Peter at the end. */
    loser: Seat | null;
    /** Timing (ms). */
    botDelay: number;
    settleDelay: number;
}

/** What the player can do. */
export type BlackPeterEvent = { type: 'PICK'; index: number } | { type: 'NEW_GAME' };

/** What the logic announces so the view can show it. */
export type BlackPeterEmitted =
    | { type: 'dealt'; hands: CardData[][] }
    | { type: 'pairsOut'; seat: Seat; cards: CardData[] }
    | { type: 'drew'; from: Seat; to: Seat; index: number; card: CardData }
    | { type: 'gameOver'; loser: Seat };

export interface BlackPeterInput {
    shuffle?: () => CardData[];
    random?: () => number;
    /** Seats nobody has. */
    empty?: boolean[];
    botDelay?: number;
    settleDelay?: number;
}
