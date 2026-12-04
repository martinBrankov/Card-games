import type { CardData, Suit } from '../../components';
import {
    PASS,
    beats,
    highCardPoints,
    lastBid,
    rankValue,
    sideOf,
    suitLength,
    winningPlay,
    type Call,
    type CallRecord,
    type Contract,
    type Play,
    type Seat,
} from './rules';

/** How the bots think: a short point count for the bidding, simple trick tactics for the play. Pure functions. */

const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];

export interface CallInput {
    seat: Seat;
    hand: readonly CardData[];
    calls: readonly CallRecord[];
    /** Every call the seat may legally make now. */
    legal: readonly Call[];
}

/** The highest level a bot dares: more points → higher. */
function levelCap(hcp: number, partnerSide: boolean): number {
    if (partnerSide) return hcp < 6 ? 0 : hcp < 10 ? 2 : hcp < 13 ? 3 : 4;
    return hcp < 11 ? 0 : hcp < 14 ? 2 : 3;
}

/** Longest suit first; a tie goes to the higher suit. */
function suitsByLength(hand: readonly CardData[]): Suit[] {
    return [...SUITS].sort((a, b) => suitLength(hand, b) - suitLength(hand, a));
}

export function chooseCall({ seat, hand, calls, legal }: CallInput): Call {
    const hcp = highCardPoints(hand);
    const bids = legal.filter((c): c is Extract<Call, { type: 'bid' }> => c.type === 'bid');
    const cheapest = (strain: string) => bids.find((b) => b.strain === strain) ?? null;
    const last = lastBid(calls);
    const suits = suitsByLength(hand);
    const balanced = SUITS.every((s) => suitLength(hand, s) >= 2) && suitLength(hand, suits[0]) <= 4;

    if (!last) {
        if (hcp >= 15 && hcp <= 17 && balanced) return cheapest('NT') ?? PASS;
        return hcp >= 13 ? (cheapest(suits[0]) ?? PASS) : PASS;
    }

    const ours = sideOf(last.seat) === sideOf(seat);
    if (ours) {
        if (last.seat === seat) return PASS;
        const cap = levelCap(hcp, true);
        const supports = last.call.strain === 'NT' ? balanced : suitLength(hand, last.call.strain) >= 3;
        const raise = supports ? cheapest(last.call.strain) : null;
        if (raise && raise.level <= cap) return raise;
        const own = cheapest(suits[0]);
        return hcp >= 10 && own && suitLength(hand, suits[0]) >= 5 && own.level <= Math.min(cap, 2) ? own : PASS;
    }

    const cap = levelCap(hcp, false);
    const trumpLength = last.call.strain === 'NT' ? 0 : suitLength(hand, last.call.strain);
    if (last.call.level >= 4 && hcp >= 12 && trumpLength >= 3 && legal.some((c) => c.type === 'double')) return { type: 'double' };
    const own = cheapest(suits[0]);
    return own && suitLength(hand, suits[0]) >= 5 && own.level <= cap ? own : PASS;
}

export interface CardInput {
    seat: Seat;
    /** The cards the seat may play. */
    legal: readonly CardData[];
    trick: readonly Play[];
    contract: Contract;
}

const isTrump = (card: CardData, contract: Contract): boolean => contract.strain !== 'NT' && card.suit === contract.strain;

/** Cheapest card first; trumps count as expensive so they are kept. */
function cheapest(cards: readonly CardData[], contract: Contract): CardData {
    return [...cards].sort((a, b) => Number(isTrump(a, contract)) - Number(isTrump(b, contract)) || rankValue(a) - rankValue(b))[0];
}

export function chooseCard({ seat, legal, trick, contract }: CardInput): CardData {
    if (!trick.length) {
        const aces = legal.filter((c) => c.rank === 'A' && !isTrump(c, contract));
        if (aces.length) return aces[0];
        const plain = legal.filter((c) => !isTrump(c, contract));
        const pool = plain.length ? plain : legal;
        const longest = [...SUITS].sort((a, b) => pool.filter((c) => c.suit === b).length - pool.filter((c) => c.suit === a).length)[0];
        return cheapest(pool.filter((c) => c.suit === longest), contract);
    }
    const best = winningPlay(trick, contract);
    if (sideOf(best.seat) === sideOf(seat)) return cheapest(legal, contract);
    const trump = contract.strain === 'NT' ? null : contract.strain;
    const winners = legal.filter((c) => beats(c, best.card, trump));
    return winners.length ? cheapest(winners, contract) : cheapest(legal, contract);
}
