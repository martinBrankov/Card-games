import type { CardData } from '../../components';
import type { HoldemRules, Street } from './rules';

/** A betting move. `call` is also the check. */
export type BetAction = { type: 'fold' } | { type: 'call' } | { type: 'raise'; to: number };

export type ActionKind = 'fold' | 'check' | 'call' | 'raise' | 'allIn' | 'smallBlind' | 'bigBlind';

export interface HoldemContext {
    rules: HoldemRules;
    random: () => number;
    /** Cards left to deal; the last one is on top. */
    deck: CardData[];
    hole: CardData[][];
    board: CardData[];
    stacks: number[];
    /** Put in on the current street. */
    bets: number[];
    /** Put in during the whole hand. */
    committed: number[];
    folded: boolean[];
    /** Seats nobody has (a private table with fewer players). */
    empty: boolean[];
    /** Out of the game (no chips). */
    out: boolean[];
    acted: boolean[];
    dealer: number;
    /** Seat to act, null when the street's betting is over. */
    toAct: number | null;
    currentBet: number;
    /** Smallest raise on top of the current bet. */
    minRaise: number;
    street: Street;
    hand: number;
    /** Last thing each seat did this street, for the table. */
    last: (ActionKind | null)[];
}

/** One step of the rules: the new context and what happened (for the game to show). */
export interface Step {
    context: HoldemContext;
    events: HoldemEmitted[];
}

export interface Settlement {
    seat: number;
    amount: number;
    /** Hand name, when there was a showdown. */
    hand: string | null;
}

/** What the logic announces. */
export type HoldemEmitted =
    | { type: 'shuffled'; deck: CardData[] }
    | { type: 'handStarted'; hand: number; dealer: number }
    | { type: 'dealt'; to: number | 'board'; card: CardData; order: number }
    | { type: 'action'; seat: number; kind: ActionKind; amount: number }
    | { type: 'betsCollected'; pot: number }
    | { type: 'showdown'; seats: number[] }
    | { type: 'settled'; winners: Settlement[]; showdown: boolean; stacks: number[] }
    | { type: 'tableCleared' }
    | { type: 'gameOver'; won: boolean }
    | { type: 'newGame'; stacks: number[] };
