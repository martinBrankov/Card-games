import { SUITS, type CardData, type Rank, type Suit } from '../../components';

/** Pure Belot card math: seats, contracts, card order and value, legal moves, tricks. No state, no timing. */

// ---------------------------------------------------------------- seats and teams

/** Play order: counter-clockwise, as in Bulgaria (you → right → partner → left). */
export type Seat = 'south' | 'east' | 'north' | 'west';
export const SEATS: readonly Seat[] = ['south', 'east', 'north', 'west'];

/** `us` = south + north (you and your partner), `them` = east + west. */
export type Team = 'us' | 'them';
export const TEAMS: readonly Team[] = ['us', 'them'];

export function teamOf(seat: Seat): Team {
    return seat === 'south' || seat === 'north' ? 'us' : 'them';
}

export function otherTeam(team: Team): Team {
    return team === 'us' ? 'them' : 'us';
}

export function nextSeat(seat: Seat, steps = 1): Seat {
    return SEATS[(SEATS.indexOf(seat) + steps) % SEATS.length];
}

export function partnerOf(seat: Seat): Seat {
    return nextSeat(seat, 2);
}

/** The four seats starting with `first`, in play order. */
export function seatsFrom(first: Seat): Seat[] {
    return SEATS.map((_, i) => nextSeat(first, i));
}

// ---------------------------------------------------------------- contracts

/** A bid: a trump suit, no trumps or all trumps. */
export type Bid = Suit | 'NT' | 'AT';
export type Call = Bid | 'PASS' | 'DOUBLE' | 'REDOUBLE';

/** Low → high. */
export const BIDS: readonly Bid[] = ['C', 'D', 'H', 'S', 'NT', 'AT'];

export interface Contract {
    bid: Bid;
    bidder: Seat;
    /** 1, ×2 after контра, ×4 after ре-контра. */
    multiplier: 1 | 2 | 4;
}

export function isBid(call: Call): call is Bid {
    return (BIDS as readonly string[]).includes(call);
}

export function bidRank(bid: Bid): number {
    return BIDS.indexOf(bid);
}

export function isSuitContract(contract: Contract): boolean {
    return contract.bid !== 'NT' && contract.bid !== 'AT';
}

export function isTrump(card: CardData, contract: Contract): boolean {
    return contract.bid === 'AT' || card.suit === contract.bid;
}

// ---------------------------------------------------------------- cards

/** The 8 ranks of the 32-card deck in natural order (for sequences). */
export const BELOT_RANKS: readonly Rank[] = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

const TRUMP_ORDER: readonly Rank[] = ['7', '8', 'Q', 'K', '10', 'A', '9', 'J'];
const PLAIN_ORDER: readonly Rank[] = ['7', '8', '9', 'J', 'Q', 'K', '10', 'A'];
const TRUMP_VALUES: Partial<Record<Rank, number>> = { J: 20, '9': 14, A: 11, '10': 10, K: 4, Q: 3 };
const PLAIN_VALUES: Partial<Record<Rank, number>> = { A: 11, '10': 10, K: 4, Q: 3, J: 2 };

export function cardPoints(card: CardData, contract: Contract): number {
    return (isTrump(card, contract) ? TRUMP_VALUES : PLAIN_VALUES)[card.rank] ?? 0;
}

/** Strength inside its suit: trumps J 9 A 10 K Q 8 7, others A 10 K Q J 9 8 7. */
export function strength(card: CardData, contract: Contract): number {
    return (isTrump(card, contract) ? TRUMP_ORDER : PLAIN_ORDER).indexOf(card.rank);
}

export function sameCard(a: CardData, b: CardData): boolean {
    return a.rank === b.rank && a.suit === b.suit;
}

export function without(cards: readonly CardData[], card: CardData): CardData[] {
    const i = cards.findIndex((c) => sameCard(c, card));
    return i === -1 ? [...cards] : [...cards.slice(0, i), ...cards.slice(i + 1)];
}

/** The 32 cards (7 – A in four suits), shuffled. Cards are dealt from the end. */
export function newBelotDeck(random: () => number = Math.random): CardData[] {
    const deck: CardData[] = [];
    for (const suit of SUITS) for (const rank of BELOT_RANKS) deck.push({ rank, suit });
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
}

// ---------------------------------------------------------------- tricks

export interface Play {
    seat: Seat;
    card: CardData;
}

/** Does `card` beat `best` (the card winning so far)? */
export function beats(card: CardData, best: CardData, contract: Contract): boolean {
    if (card.suit === best.suit) return strength(card, contract) > strength(best, contract);
    return isSuitContract(contract) && isTrump(card, contract) && !isTrump(best, contract);
}

/** Who is winning the trick so far. */
export function winningPlay(trick: readonly Play[], contract: Contract): Play {
    return trick.reduce((best, play) => (beats(play.card, best.card, contract) ? play : best));
}

export function trickPoints(cards: readonly CardData[], contract: Contract): number {
    return cards.reduce((sum, card) => sum + cardPoints(card, contract), 0);
}

/**
 * Cards `seat` may play:
 * - follow suit; in a trump suit (and in All trumps) also go higher if you can;
 * - out of the suit in a suit contract: trump (over-trump an opponent's trump if you can),
 *   unless your partner is winning the trick;
 * - otherwise anything.
 */
export function legalCards(hand: readonly CardData[], trick: readonly Play[], contract: Contract, seat: Seat): CardData[] {
    if (trick.length === 0) return [...hand];
    const led = trick[0].card;
    const sameSuit = hand.filter((c) => c.suit === led.suit);
    if (sameSuit.length) {
        if (!isTrump(led, contract)) return sameSuit;
        const best = highestOfSuit(trick, led.suit, contract);
        const higher = sameSuit.filter((c) => strength(c, contract) > strength(best, contract));
        return higher.length ? higher : sameSuit;
    }
    if (!isSuitContract(contract)) return [...hand];

    const partnerWinning = teamOf(winningPlay(trick, contract).seat) === teamOf(seat);
    const trumps = hand.filter((c) => isTrump(c, contract));
    if (partnerWinning || !trumps.length) return [...hand];
    const trumpsOnTable = trick.filter((p) => isTrump(p.card, contract));
    if (!trumpsOnTable.length) return trumps;
    const best = highestOfSuit(trick, contract.bid as Suit, contract);
    const over = trumps.filter((c) => strength(c, contract) > strength(best, contract));
    return over.length ? over : [...hand];
}

function highestOfSuit(trick: readonly Play[], suit: Suit, contract: Contract): CardData {
    return trick
        .map((p) => p.card)
        .filter((c) => c.suit === suit)
        .reduce((best, c) => (strength(c, contract) > strength(best, contract) ? c : best));
}

// ---------------------------------------------------------------- belot (K + Q)

/**
 * Playing a K or Q while holding its partner announces Belot (20):
 * the trump suit in a suit contract, any suit in All trumps (when leading or following that suit).
 */
export function isBelotCard(hand: readonly CardData[], card: CardData, trick: readonly Play[], contract: Contract): boolean {
    if (contract.bid === 'NT') return false;
    const partner: Rank | null = card.rank === 'K' ? 'Q' : card.rank === 'Q' ? 'K' : null;
    if (!partner || !hand.some((c) => c.rank === partner && c.suit === card.suit)) return false;
    if (contract.bid === 'AT') return trick.length === 0 || trick[0].card.suit === card.suit;
    return card.suit === contract.bid;
}
