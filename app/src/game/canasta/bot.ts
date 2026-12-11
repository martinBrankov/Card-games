import { MELD_RANKS, addToMeld, discard, hasCanasta, isBlackThree, isWild, newMeld, pileTakers, sumValue, type CCard, type Rank, type Table } from './rules';

/** Георги's play: he sees his hand, the melds and the pile's top card. */

/** Takes the pile when he can and it holds more than its top card (or its top makes his meld). */
export function wantsPile(t: Table, minimum: number): boolean {
    return !!pileTakers(t, t.turn, minimum) && t.pile.length >= 2;
}

/** Applies one change if it is allowed (null = it was not). */
type Try = (t: Table) => Table | null;
function attempt(t: Table, change: Try): Table | null {
    return change(t);
}

/**
 * His melding: natural cards onto his melds, new melds of three naturals (or two and a wild card when he has
 * cards to spare – the first meld only when it reaches the minimum), wild cards onto melds of five or six to make
 * a canasta; then he throws a black three, else his loneliest low card, never a wild card.
 */
export function playTurn(start: Table, minimum: number): Table {
    let t = start;
    const seat = t.turn;
    for (let guard = 0; guard < 30; guard++) {
        const hand = t.hands[seat];
        let changed: Table | null = null;
        // naturals onto existing melds
        for (const m of t.melds[seat]) {
            const ids = hand.filter((c) => c.rank === m.rank).map((c) => c.id);
            if (ids.length && (changed = attempt(t, (x) => addToMeld(x, m.rank, ids)))) break;
        }
        // new melds: the most valuable first
        if (!changed) {
            const groups = MELD_RANKS.map((rank) => ({ rank, cards: hand.filter((c) => c.rank === rank) }))
                .filter((g) => g.cards.length >= 2 && !t.melds[seat].some((m) => m.rank === g.rank))
                .sort((a, b) => sumValue(b.cards) - sumValue(a.cards));
            const wilds = hand.filter(isWild);
            for (const g of groups) {
                const ids = g.cards.length >= 3 ? g.cards.map((c) => c.id) : wilds.length && hand.length > 6 ? [...g.cards.map((c) => c.id), wilds[0].id] : null;
                if (ids && (changed = attempt(t, (x) => newMeld(x, ids, minimum)))) break;
            }
        }
        // a wild card to finish a canasta
        if (!changed) {
            const wild = hand.find(isWild);
            const near = t.melds[seat].find((m) => m.cards.length >= 5 && m.cards.length < 7);
            if (wild && near) changed = attempt(t, (x) => addToMeld(x, near.rank as Rank, [wild.id]));
        }
        if (!changed) break;
        t = changed;
        if (t.out) return t;
    }
    if (t.out) return t;
    return discard(t, chooseDiscard(t.hands[seat], hasCanasta(t, seat)).id) ?? discard(t, t.hands[seat].find((c) => !isWild(c))?.id ?? t.hands[seat][0].id) ?? t;
}

/** The card to throw: a black three, else the card whose rank he holds least of (low first), wild cards last. */
export function chooseDiscard(hand: readonly CCard[], _canGoOut: boolean): CCard {
    const black = hand.find(isBlackThree);
    if (black) return black;
    const count = (r: Rank) => hand.filter((c) => c.rank === r).length;
    const plain = hand.filter((c) => !isWild(c));
    const pool = plain.length ? plain : [...hand];
    return pool.reduce((a, b) => (count(b.rank) < count(a.rank) || (count(b.rank) === count(a.rank) && sumValue([b]) < sumValue([a])) ? b : a));
}
