import { SUITS, type CardData, type Suit } from '../../components';
import { beats, highestOf, legalCards, rankValue, winningPlay, type Play, type Trump } from './rules';

/**
 * A simple, honest bot: it sees only its own cards and the table.
 * Everyone always wants as many tricks as possible (the score is tricks minus quota).
 */

const ACE = 12;

/** Give away: the lowest card of the shortest suit (never an ace if there is a choice). */
export function chooseGift(hand: readonly CardData[]): CardData {
    const length = (s: Suit) => hand.filter((c) => c.suit === s).length;
    const candidates = hand.filter((c) => rankValue(c) < ACE);
    return [...(candidates.length ? candidates : hand)].sort((a, b) => length(a.suit) - length(b.suit) || rankValue(a) - rankValue(b))[0];
}

/** Trump: the suit with the most strength (count + high cards); no trumps with many aces and no long suit. */
export function chooseTrump(hand: readonly CardData[]): Trump {
    const strength = (s: Suit) => hand.filter((c) => c.suit === s).reduce((sum, c) => sum + 2 + Math.max(0, rankValue(c) - 8), 0);
    const best = [...SUITS].sort((a, b) => strength(b) - strength(a))[0];
    const longest = Math.max(...SUITS.map((s) => hand.filter((c) => c.suit === s).length));
    const aces = hand.filter((c) => rankValue(c) === ACE).length;
    return longest <= 4 && aces >= 3 ? null : best;
}

/** Lay down: the lowest side-suit cards, shortest suits first (to make voids), keeping aces and kings. */
export function chooseDiscards(hand: readonly CardData[], trump: Trump, count: number): CardData[] {
    const length = (s: Suit) => hand.filter((c) => c.suit === s).length;
    const order = (cards: CardData[]) => cards.sort((a, b) => length(a.suit) - length(b.suit) || rankValue(a) - rankValue(b));
    const side = order(hand.filter((c) => c.suit !== trump && rankValue(c) < ACE - 1));
    const rest = order(hand.filter((c) => !side.includes(c))).sort((a, b) => rankValue(a) - rankValue(b));
    return [...side, ...rest].slice(0, count);
}

/** Play: lead a winner if sure, else low; follow with the cheapest card that wins, else the lowest. */
export function chooseCard(hand: readonly CardData[], trick: readonly Play[], trump: Trump): CardData {
    const legal = legalCards(hand, trick);
    // the cheapest card: side suits before trumps, then the lowest rank
    const low = (cards: CardData[]) => [...cards].sort((a, b) => Number(a.suit === trump) - Number(b.suit === trump) || rankValue(a) - rankValue(b))[0];
    if (!trick.length) {
        const aces = legal.filter((c) => rankValue(c) === ACE && c.suit !== trump);
        if (aces.length) return aces[0];
        const trumps = trump ? legal.filter((c) => c.suit === trump) : [];
        if (trumps.length >= 5) return highestOf(trumps, trump!)!;
        const length = (s: Suit) => legal.filter((c) => c.suit === s).length;
        const longest = [...legal].sort((a, b) => length(b.suit) - length(a.suit))[0].suit;
        const side = legal.filter((c) => c.suit === longest && c.suit !== trump);
        return side.length ? low(side) : low(legal);
    }
    const best = winningPlay(trick, trump).card;
    const led = trick[0].card.suit;
    const winners = legal.filter((c) => beats(c, best, led, trump));
    return winners.length ? low(winners) : low(legal);
}
