import type { CardData } from '../../components';
import { bestDiscard, deadwood, same } from './rules';

/** Георги's choices: he sees his hand and the discard pile's top card; nothing else. */

/** Takes the discard pile's card when, after throwing his worst card (not that one), his deadwood gets lower. */
export function takesDiscard(hand: readonly CardData[], top: CardData | undefined): boolean {
    if (!top) return false;
    const now = deadwood(hand);
    const withTop = [...hand, top];
    const throwAway = bestDiscard(withTop);
    return !same(throwAway.card, top) && throwAway.points < now;
}

/** The card to throw (never `keep`, the card just taken) and whether to knock with it (deadwood within the limit). */
export function chooseDiscard(hand: readonly CardData[], knockLimit: number, keep: CardData | null = null): { card: CardData; knock: boolean } {
    const { card, points } = bestDiscard(hand, keep);
    return { card, knock: points <= knockLimit };
}
