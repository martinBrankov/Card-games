import type { CardData } from '../../components';
import { DEMANDABLE, SUITS, attackOf, isSpecial, same, type Choice } from './rules';

/** The bots' choices: they see their hand, the playable cards and how many cards the next player holds. */

/** The card to play (null = draw): attack a next player close to winning; else keep the suits it holds most of. */
export function chooseCard(hand: readonly CardData[], playable: readonly CardData[], nextCount: number): CardData | null {
    if (!playable.length) return null;
    const count = (suit: string, without: CardData) => hand.filter((c) => c.suit === suit && !same(c, without)).length;
    const score = (c: CardData) => {
        let s = count(c.suit, c);
        if (attackOf(c) && nextCount <= 2) s += 10;
        if (isSpecial(c) && !attackOf(c)) s -= 2; // keep aces, jacks and fours for later
        if (attackOf(c) && nextCount > 2) s -= 1;
        return s;
    };
    return playable.reduce((a, b) => (score(b) > score(a) ? b : a));
}

/** What an ace or a jack asks for: the suit / the rank it holds most of. */
export function chooseFor(hand: readonly CardData[], card: CardData): Choice {
    const rest = hand.filter((c) => !same(c, card));
    if (card.rank === 'A') return { suit: SUITS.reduce((a, b) => (rest.filter((c) => c.suit === b).length > rest.filter((c) => c.suit === a).length ? b : a)) };
    if (card.rank === 'J') {
        const ranks = DEMANDABLE.map((rank) => ({ rank, n: rest.filter((c) => c.rank === rank).length })).filter((r) => r.n > 0);
        const best = ranks.reduce<{ rank: CardData['rank']; n: number } | null>((a, b) => (!a || b.n > a.n ? b : a), null);
        return { rank: best?.rank ?? null };
    }
    return {};
}
