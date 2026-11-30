/**
 * What the game logic takes from `components`, without Pixi: the simulations run in Node.
 * tools/check/logic.mjs puts this file in place of every `…/components` import. Keep it in step
 * with components/base/decks.ts and the card types.
 */
export const SUITS = ['S', 'H', 'D', 'C'] as const;
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
export const DECK_RANKS = {
    full: ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'],
    '7-A': ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'],
    '9-A': ['9', '10', 'J', 'Q', 'K', 'A'],
} as const;
export function deckCards(kind: keyof typeof DECK_RANKS) {
    return SUITS.flatMap((suit) => DECK_RANKS[kind].map((rank) => ({ rank, suit })));
}
export function shuffle<T>(cards: readonly T[], random: () => number = Math.random): T[] {
    const out = [...cards];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}
