import { SUITS, type CardData, type Rank, type Suit } from '../../components';

/** Pure Santase (66) card math: values, ranks, legal moves, tricks, scoring. No state, no timing. */

export type Side = 'player' | 'bot';

export const SIDES: readonly Side[] = ['player', 'bot'];

/** The six ranks of the 24-card deck, low → high. */
export const SANTASE_RANKS: readonly Rank[] = ['9', 'J', 'Q', 'K', '10', 'A'];

const CARD_VALUES: Partial<Record<Rank, number>> = { '9': 0, J: 2, Q: 3, K: 4, '10': 10, A: 11 };

export interface SantaseRules {
    /** Points that win a hand. */
    target: number;
    /** Game points that win the match. */
    matchTarget: number;
    /** Game points for the opponent when a player closes and misses 66. */
    closeFailPoints: number;
    /** Extra points for the last trick (talon not closed). */
    lastTrickBonus: number;
    marriage: number;
    trumpMarriage: number;
    /** Pacing in ms. */
    dealDelay: number;
    drawDelay: number;
    botDelay: number;
    trickDelay: number;
}

export const DEFAULT_SANTASE_RULES: SantaseRules = {
    target: 66,
    matchTarget: 11,
    closeFailPoints: 3,
    lastTrickBonus: 10,
    marriage: 20,
    trumpMarriage: 40,
    dealDelay: 110,
    drawDelay: 260,
    botDelay: 750,
    trickDelay: 850,
};

export interface Play {
    side: Side;
    card: CardData;
}

export function other(side: Side): Side {
    return side === 'player' ? 'bot' : 'player';
}

export function cardValue(card: CardData): number {
    return CARD_VALUES[card.rank] ?? 0;
}

export function rankOf(card: CardData): number {
    return SANTASE_RANKS.indexOf(card.rank);
}

export function sameCard(a: CardData, b: CardData): boolean {
    return a.rank === b.rank && a.suit === b.suit;
}

export function without(cards: readonly CardData[], card: CardData): CardData[] {
    const i = cards.findIndex((c) => sameCard(c, card));
    return i === -1 ? [...cards] : [...cards.slice(0, i), ...cards.slice(i + 1)];
}

/** The 24 cards (9 – A in four suits), shuffled. Cards are dealt from the end. */
export function newSantaseDeck(random: () => number = Math.random): CardData[] {
    const deck: CardData[] = [];
    for (const suit of SUITS) for (const rank of SANTASE_RANKS) deck.push({ rank, suit });
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
}

/** Does `card`, played after `led`, take the trick? */
export function beats(card: CardData, led: CardData, trumpSuit: Suit): boolean {
    if (card.suit === led.suit) return rankOf(card) > rankOf(led);
    return card.suit === trumpSuit;
}

export function trickWinner(trick: readonly Play[], trumpSuit: Suit): Side {
    const [lead, answer] = trick;
    return beats(answer.card, lead.card, trumpSuit) ? answer.side : lead.side;
}

export function trickPoints(trick: readonly Play[]): number {
    return trick.reduce((sum, play) => sum + cardValue(play.card), 0);
}

/**
 * Cards that may be played. While the talon is open anything goes; once it is closed or
 * empty you must follow suit (and take the trick if you can), otherwise trump if you can.
 */
export function legalCards(hand: readonly CardData[], led: CardData | null, trumpSuit: Suit, strict: boolean): CardData[] {
    if (!led || !strict) return [...hand];
    const sameSuit = hand.filter((c) => c.suit === led.suit);
    if (sameSuit.length) {
        const higher = sameSuit.filter((c) => rankOf(c) > rankOf(led));
        return higher.length ? higher : sameSuit;
    }
    const trumps = hand.filter((c) => c.suit === trumpSuit);
    return trumps.length ? trumps : [...hand];
}

/** A king or queen whose partner is in the same hand (20 / 40). */
export function isMarriageCard(hand: readonly CardData[], card: CardData): boolean {
    const partner: Rank | null = card.rank === 'K' ? 'Q' : card.rank === 'Q' ? 'K' : null;
    return partner !== null && hand.some((c) => c.rank === partner && c.suit === card.suit);
}

export function marriagePoints(suit: Suit, trumpSuit: Suit, rules: SantaseRules): number {
    return suit === trumpSuit ? rules.trumpMarriage : rules.marriage;
}

/** 3 if the loser took no trick, 2 if the loser has under half the target, else 1. */
export function gamePointsFor(loserPoints: number, loserTricks: number, rules: SantaseRules): number {
    if (loserTricks === 0) return 3;
    return loserPoints < rules.target / 2 ? 2 : 1;
}

/** Suits alternate colours in a sorted hand: ♠ ♥ ♣ ♦. */
const SUIT_ORDER: readonly Suit[] = ['S', 'H', 'C', 'D'];

function sortKey(card: CardData): number {
    return SUIT_ORDER.indexOf(card.suit) * 10 + rankOf(card);
}

/** Where a card goes in a hand sorted by suit, then rank. */
export function sortedIndex(hand: readonly CardData[], card: CardData): number {
    const key = sortKey(card);
    const i = hand.findIndex((c) => sortKey(c) > key);
    return i === -1 ? hand.length : i;
}
