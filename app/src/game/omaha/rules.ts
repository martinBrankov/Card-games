import { evaluateFive, payouts as share, type Pot } from '../poker-kit/hands';
import { deckCards, shuffle, type CardData, type DeckKind } from '../../components';

export { CATEGORIES, buildPots, categoryOf, evaluateFive, rankValue, type Category, type Pot } from '../poker-kit/hands';

/** Pure Pot-Limit Omaha math: hand ranking, pots and payouts. No state, no timing. */

/** Three seats: 0 = the player (bottom), 1 = Георги (top left), 2 = Елена (top right), clockwise from the player. */
export const SEATS = 3;
/** Private cards per seat. */
export const HOLE_CARDS = 4;
export const OMAHA_DECK: DeckKind = 'full';

export type Street = 'preflop' | 'flop' | 'turn' | 'river';

export interface OmahaRules {
    startingChips: number;
    smallBlind: number;
    bigBlind: number;
    /** Pacing in ms. */
    dealGap: number;
    botDelay: number;
    streetDelay: number;
    dealPause: number;
    /** People at every seat: the game goes on until one seat has all the chips, not until the player is out. */
    lastOneWins?: boolean;
}

export const DEFAULT_RULES: OmahaRules = {
    startingChips: 1000,
    smallBlind: 10,
    bigBlind: 20,
    dealGap: 160,
    botDelay: 900,
    streetDelay: 900,
    dealPause: 1100,
};

/** A fresh shuffled 52-card deck. */
export function newDeck(random: () => number = Math.random): CardData[] {
    return shuffle(deckCards(OMAHA_DECK), random);
}

/**
 * Omaha: the best five cards made of exactly two of the four private cards and exactly three of the
 * board (60 candidates on a full board). With fewer than five board cards only the cards that exist are used.
 */
export function evaluate(hole: readonly CardData[], board: readonly CardData[]): number {
    if (board.length < 3) throw new Error('Omaha needs at least three board cards to rank a hand');
    let best = -1;
    for (let a = 0; a < hole.length - 1; a++)
        for (let b = a + 1; b < hole.length; b++)
            for (let c = 0; c < board.length - 2; c++)
                for (let d = c + 1; d < board.length - 1; d++)
                    for (let e = d + 1; e < board.length; e++) best = Math.max(best, evaluateFive([hole[a], hole[b], board[c], board[d], board[e]]));
    return best;
}

// ---------------------------------------------------------------- pots

/** The part of the biggest contribution nobody matched: it goes back to its owner before the pots are made. */
export function uncalled(committed: readonly number[]): { seat: number; amount: number } | null {
    const sorted = [...committed].sort((a, b) => b - a);
    const amount = sorted[0] - (sorted[1] ?? 0);
    if (amount <= 0) return null;
    return { seat: committed.indexOf(sorted[0]), amount };
}

/** What each seat wins (`poker-kit`), at this table's seats. */
export const payouts = (pots: readonly Pot[], scores: readonly number[], dealer: number): number[] => share(pots, scores, dealer, SEATS);
