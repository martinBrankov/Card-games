import type { CardData, Rank, Suit } from '../../components';
import { BIDS, bidRank, cardPoints, isSuitContract, isTrump, teamOf, winningPlay, type Bid, type Call, type Contract, type Play, type Seat } from './rules';

/** A simple, readable Belot player: what to bid and which card to play. Pure functions. */

// ---------------------------------------------------------------- bidding

export interface BidView {
    seat: Seat;
    /** The first 5 cards. */
    hand: readonly CardData[];
    contract: Contract | null;
    legal: readonly Call[];
}

const TRUMP_WEIGHT: Partial<Record<Rank, number>> = { J: 4, '9': 3, A: 2, '10': 1.5, K: 1, Q: 1, '8': 0.5, '7': 0.5 };
const SUIT_BID_AT = 6;
const NO_TRUMPS_BID_AT = 7;
const ALL_TRUMPS_BID_AT = 8.5;
const PARTNER_MARGIN = 2;

export function chooseCall(view: BidView): Call {
    const ours = view.contract ? teamOf(view.contract.bidder) === teamOf(view.seat) : false;
    if (view.legal.includes('REDOUBLE') && strongest(view.hand) >= ALL_TRUMPS_BID_AT) return 'REDOUBLE';
    if (view.legal.includes('DOUBLE') && view.contract && canBreak(view.hand, view.contract)) return 'DOUBLE';

    // Over a partner's bid only with a clearly better game.
    const margin = (bid: Bid) => bidScore(view.hand, bid) - threshold(bid);
    const wanted = BIDS.filter((bid) => view.legal.includes(bid) && margin(bid) >= (ours ? PARTNER_MARGIN : 0));
    if (!wanted.length) return 'PASS';
    return wanted.reduce((best, bid) => (margin(bid) > margin(best) || (margin(bid) === margin(best) && bidRank(bid) > bidRank(best)) ? bid : best));
}

function threshold(bid: Bid): number {
    return bid === 'NT' ? NO_TRUMPS_BID_AT : bid === 'AT' ? ALL_TRUMPS_BID_AT : SUIT_BID_AT;
}

function bidScore(hand: readonly CardData[], bid: Bid): number {
    if (bid === 'AT') return hand.reduce((s, c) => s + (c.rank === 'J' ? 3.5 : c.rank === '9' ? 2 : c.rank === 'A' ? 0.8 : 0), 0);
    if (bid === 'NT') {
        return hand.reduce((s, c) => s + (c.rank === 'A' ? 2.5 : c.rank === '10' ? (hand.some((a) => a.rank === 'A' && a.suit === c.suit) ? 1.5 : 0.7) : 0), 0);
    }
    const trumps = hand.filter((c) => c.suit === bid);
    if (!trumps.some((c) => c.rank === 'J' || c.rank === '9')) return 0;
    const trumpScore = trumps.reduce((s, c) => s + (TRUMP_WEIGHT[c.rank] ?? 0), 0);
    const sideAces = hand.filter((c) => c.suit !== bid && c.rank === 'A').length;
    return trumpScore + sideAces * 1.2;
}

function strongest(hand: readonly CardData[]): number {
    return Math.max(...BIDS.map((bid) => bidScore(hand, bid)));
}

/** Контра: we hold the top trumps of their game. */
function canBreak(hand: readonly CardData[], contract: Contract): boolean {
    if (contract.bid === 'NT') return hand.filter((c) => c.rank === 'A').length >= 3;
    if (contract.bid === 'AT') return hand.filter((c) => c.rank === 'J').length >= 2 && hand.some((c) => c.rank === '9');
    const has = (rank: Rank) => hand.some((c) => c.suit === contract.bid && c.rank === rank);
    return has('J') && has('9');
}

// ---------------------------------------------------------------- playing

export interface PlayView {
    seat: Seat;
    hand: readonly CardData[];
    legal: readonly CardData[];
    trick: readonly Play[];
    contract: Contract;
    /** Every card played so far in this hand. */
    played: readonly CardData[];
}

export function chooseCard(view: PlayView): CardData {
    return view.trick.length === 0 ? chooseLead(view) : chooseAnswer(view);
}

function chooseLead({ legal, contract, seat, played }: PlayView): CardData {
    const ours = teamOf(contract.bidder) === teamOf(seat);
    const isPlayed = (rank: Rank, suit: Suit) => played.some((c) => c.rank === rank && c.suit === suit);

    // Pull trumps when it's our game: the jack first, then the nine once the jack is gone.
    if (ours && contract.bid !== 'NT') {
        const boss = legal.find((c) => isTrump(c, contract) && (c.rank === 'J' || (c.rank === '9' && isPlayed('J', c.suit))));
        if (boss) return boss;
    }
    // Cash a sure winner in a plain suit (in All trumps no suit is plain).
    const isPlain = (c: CardData) => !isTrump(c, contract);
    const ace = legal.find((c) => c.rank === 'A' && isPlain(c));
    if (ace) return ace;
    const tenAfterAce = legal.find((c) => c.rank === '10' && isPlain(c) && isPlayed('A', c.suit));
    if (tenAfterAce) return tenAfterAce;
    return cheapest(legal.filter(isPlain), contract) ?? cheapest(legal, contract)!;
}

function chooseAnswer({ legal, trick, contract, seat }: PlayView): CardData {
    const winning = winningPlay(trick, contract);
    const partnerWinning = teamOf(winning.seat) === teamOf(seat);
    const winsWith = (card: CardData) => winningPlay([...trick, { seat, card }], contract).seat === seat;

    if (partnerWinning) {
        const lastToPlay = trick.length === 3;
        if (lastToPlay || cardPoints(winning.card, contract) >= 10) return mostPoints(legal, contract);
        return cheapest(legal, contract)!;
    }
    const winners = legal.filter(winsWith);
    if (winners.length) return cheapest(winners, contract)!;
    return cheapest(legal, contract)!;
}

/** Lowest points, trumps last. */
function cheapest(cards: readonly CardData[], contract: Contract): CardData | undefined {
    const cost = (c: CardData) => cardPoints(c, contract) + (isSuitContract(contract) && isTrump(c, contract) ? 15 : 0);
    return [...cards].sort((a, b) => cost(a) - cost(b))[0];
}

/** Give points to the partner: the richest card that isn't a trump (if possible). */
function mostPoints(cards: readonly CardData[], contract: Contract): CardData {
    const plain = cards.filter((c) => !(isSuitContract(contract) && isTrump(c, contract)));
    const pool = plain.length ? plain : cards;
    return [...pool].sort((a, b) => cardPoints(b, contract) - cardPoints(a, contract))[0];
}
