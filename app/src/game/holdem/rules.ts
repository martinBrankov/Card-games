import { evaluateFive, payouts as share, type Pot } from '../poker-kit/hands';
import { deckCards, shuffle, type CardData, type DeckKind } from '../../components';

export { CATEGORIES, buildPots, categoryOf, evaluateFive, rankValue, type Category, type Pot } from '../poker-kit/hands';

/** Pure Texas Hold'em math: hand ranking, pots and payouts. No state, no timing. */

/** Four seats: 0 = the player, 1 = west, 2 = north, 3 = east (clockwise from the player). */
export const SEATS = 4;
export const HOLDEM_DECK: DeckKind = 'full';

export type Street = 'preflop' | 'flop' | 'turn' | 'river';

export interface HoldemRules {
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

export const DEFAULT_RULES: HoldemRules = {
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
    return shuffle(deckCards(HOLDEM_DECK), random);
}

/** Best five of five to seven cards. */
export function evaluate(cards: readonly CardData[]): number {
    if (cards.length <= 5) return evaluateFive(cards);
    let best = -1;
    const n = cards.length;
    for (let a = 0; a < n - 4; a++)
        for (let b = a + 1; b < n - 3; b++)
            for (let c = b + 1; c < n - 2; c++)
                for (let d = c + 1; d < n - 1; d++)
                    for (let e = d + 1; e < n; e++) best = Math.max(best, evaluateFive([cards[a], cards[b], cards[c], cards[d], cards[e]]));
    return best;
}

/** What each seat wins (`poker-kit`), at this table's seats. */
export const payouts = (pots: readonly Pot[], scores: readonly number[], dealer: number): number[] => share(pots, scores, dealer, SEATS);
