import type { CardData } from '../../components';
import { cardPoints, isQueenOfSpades, rankValue, type Play } from './rules';

/** The bots' choices. They see their own hand, the trick on the table and the legal cards; nothing else. */

/** How much a card is worth getting rid of: the queen, ace and king of spades, then high hearts, then high cards. */
function danger(c: CardData): number {
    if (isQueenOfSpades(c)) return 100;
    if (c.suit === 'S' && rankValue(c) > 12) return 90 + rankValue(c);
    if (c.suit === 'H') return 40 + rankValue(c);
    return rankValue(c);
}

/** The cards to pass: the most dangerous ones. */
export function choosePass(hand: readonly CardData[], count: number): CardData[] {
    return [...hand].sort((a, b) => danger(b) - danger(a)).slice(0, count);
}

/**
 * The card to play: lead low (no hearts, no high spades while that can be helped); follow under the trick's best
 * card when possible (the queen of spades onto a king or ace of spades); when it must win, win high – but take
 * the queen only when nothing else wins; with no card of the suit, throw the queen, then the highest heart, then
 * the highest card.
 */
export function choosePlay(trick: readonly Play[], legal: readonly CardData[]): CardData {
    const low = (cards: readonly CardData[]) => cards.reduce((a, b) => (rankValue(b) < rankValue(a) ? b : a));
    const high = (cards: readonly CardData[]) => cards.reduce((a, b) => (rankValue(b) > rankValue(a) ? b : a));
    if (!trick.length) {
        const safe = legal.filter((c) => c.suit !== 'H' && !(c.suit === 'S' && rankValue(c) >= 12));
        return low(safe.length ? safe : legal);
    }
    const led = trick[0].card.suit;
    const following = legal.filter((c) => c.suit === led);
    if (following.length) {
        const best = trick.filter((p) => p.card.suit === led).reduce((a, b) => (rankValue(b.card) > rankValue(a.card) ? b : a)).card;
        const queen = following.find(isQueenOfSpades);
        if (queen && rankValue(best) > 12) return queen;
        const under = following.filter((c) => rankValue(c) < rankValue(best));
        if (under.length) return high(under);
        const last = trick.length === 3;
        const points = trick.reduce((s, p) => s + cardPoints(p.card), 0);
        const notQueen = following.filter((c) => !isQueenOfSpades(c));
        if (last && points === 0 && notQueen.length) return high(notQueen);
        return low(notQueen.length ? notQueen : following);
    }
    const queen = legal.find(isQueenOfSpades);
    if (queen) return queen;
    const hearts = legal.filter((c) => c.suit === 'H');
    if (hearts.length) return high(hearts);
    return legal.reduce((a, b) => (danger(b) > danger(a) ? b : a));
}
