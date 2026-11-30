import { SUITS, type CardData, type Rank } from '../../elements';

/**
 * The decks the games are played with:
 *   full  all 52 cards, 2 – A   (Blackjack)
 *   7-A   32 cards              (Belot)
 *   9-A   24 cards              (Santase)
 *
 * The same ids are listed in public/asset-packs/index.json (`decks`), where the docs read them.
 * An asset pack has one face per card (roles card2C … cardAS); a game loads only the faces of its deck.
 */
export type DeckKind = 'full' | '7-A' | '9-A';

export const DECK_RANKS: Readonly<Record<DeckKind, readonly Rank[]>> = {
    full: ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'],
    '7-A': ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'],
    '9-A': ['9', '10', 'J', 'Q', 'K', 'A'],
};

/** Every card of a deck, in order: suit by suit, low to high. */
export function deckCards(kind: DeckKind): CardData[] {
    return SUITS.flatMap((suit) => DECK_RANKS[kind].map((rank) => ({ rank, suit })));
}

/** The cards in random order (Fisher–Yates). Tests pass their own `random`. */
export function shuffle<T>(cards: readonly T[], random: () => number = Math.random): T[] {
    const out = [...cards];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}
