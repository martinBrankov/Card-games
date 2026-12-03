import { deckCards, type CardData, type DeckKind } from '../../components';

/** Pure War math: card strength, who holds what, how a stake is ordered. No state, no timing. */

export type Side = 'you' | 'georgi';

/** Players in the order cards go into the stake: the player's card comes before Георги's. */
export const SIDES: readonly Side[] = ['you', 'georgi'];

/** The deck of the game: 52 cards, no jokers. */
export const WAR_DECK: DeckKind = 'full';

export interface WarRules {
    /** Face-down cards each side adds in a war. */
    warDown: number;
    /** Comparisons (turns and war reveals) after which a game without a winner is a draw. */
    limit: number;
    /** Pacing in ms. */
    revealDelay: number;
    collectDelay: number;
    warDelay: number;
}

export const DEFAULT_RULES: WarRules = { warDown: 3, limit: 1000, revealDelay: 650, collectDelay: 900, warDelay: 1100 };

const STRENGTH: Record<string, number> = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14 };

/** 2 – 10, J = 11, Q = 12, K = 13, A = 14. Suits do not matter. */
export function strength(card: CardData): number {
    return STRENGTH[card.rank];
}

/** A fresh, unshuffled deck of 52 cards. */
export function fullDeck(): CardData[] {
    return deckCards(WAR_DECK);
}

export const other = (side: Side): Side => (side === 'you' ? 'georgi' : 'you');

/** Cards one side must hold at the start of a war: the face-down ones and one to turn up. */
export const warNeeds = (rules: WarRules): number => rules.warDown + 1;
