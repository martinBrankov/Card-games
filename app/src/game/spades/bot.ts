import type { CardData } from '../../components';
import { TRUMP, beats, partnerOf, rankValue, winningPlay, type Play, type Seat } from './rules';

/** The bots' choices. They see their own hand, the trick on the table, the bids; nothing else. */

/**
 * How many tricks a hand should take: an ace 1, a king with a guard ¾, a queen of spades with two guards ½;
 * every spade past the third 1; a short side suit with spades to trump it ½ (a void) or ¼ (a singleton).
 */
export function estimateBid(hand: readonly CardData[]): number {
    const bySuit = (s: string) => hand.filter((c) => c.suit === s);
    let tricks = 0;
    for (const suit of ['S', 'H', 'D', 'C']) {
        const cards = bySuit(suit);
        const has = (r: string) => cards.some((c) => c.rank === r);
        if (has('A')) tricks += 1;
        if (has('K') && cards.length >= 2) tricks += 0.75;
        if (suit === TRUMP && has('Q') && cards.length >= 3) tricks += 0.5;
        if (suit === TRUMP && cards.length > 3) tricks += cards.length - 3;
        if (suit !== TRUMP && bySuit(TRUMP).length >= 2) tricks += cards.length === 0 ? 0.5 : cards.length === 1 ? 0.25 : 0;
    }
    return Math.max(1, Math.min(13, Math.round(tricks)));
}

const low = (cards: readonly CardData[]) => cards.reduce((a, b) => (rankValue(b) < rankValue(a) ? b : a));
const high = (cards: readonly CardData[]) => cards.reduce((a, b) => (rankValue(b) > rankValue(a) ? b : a));
/** The lowest card of the lowest-valued suit, trumps last. */
const cheapest = (cards: readonly CardData[]) => {
    const side = cards.filter((c) => c.suit !== TRUMP);
    return low(side.length ? side : cards);
};

/**
 * The card to play: lead an ace, else low from the longest side suit; follow with the lowest card that wins
 * (nothing when the partner already wins with a high card – then the lowest); with no card of the suit trump
 * low (unless the partner is winning), else throw the cheapest card.
 */
export function choosePlay(seat: Seat, hand: readonly CardData[], trick: readonly Play[], legal: readonly CardData[]): CardData {
    if (!trick.length) {
        const ace = legal.find((c) => c.rank === 'A' && c.suit !== TRUMP);
        if (ace) return ace;
        const side = legal.filter((c) => c.suit !== TRUMP);
        if (side.length) {
            const counts = new Map<string, number>();
            for (const c of hand) counts.set(c.suit, (counts.get(c.suit) ?? 0) + 1);
            const longest = side.reduce((a, b) => ((counts.get(b.suit) ?? 0) > (counts.get(a.suit) ?? 0) ? b : a)).suit;
            return low(side.filter((c) => c.suit === longest));
        }
        return high(legal);
    }
    const led = trick[0].card.suit;
    const best = winningPlay(trick);
    const partnerWins = best.seat === partnerOf(seat) && (rankValue(best.card) >= 12 || best.card.suit === TRUMP || trick.length === 3);
    const winners = legal.filter((c) => beats(c, best.card, led));
    if (partnerWins || !winners.length) return cheapest(legal);
    return low(winners);
}
