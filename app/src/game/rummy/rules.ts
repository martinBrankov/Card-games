import { deckCards, type CardData } from '../../components';

/**
 * Pure „Руми“ (gin rummy for two) rules: melds, deadwood, knocking, laying off, the points of a hand.
 * Melds are sets (three or four of a rank) and runs (three or more in a row of one suit, the ace low).
 * Deadwood is what is left: A 1, 2 – 10 by number, J / Q / K 10. No state, no timing.
 */

export type Seat = 'you' | 'georgi';
export const SEATS: readonly Seat[] = ['you', 'georgi'];
export const other = (seat: Seat): Seat => (seat === 'you' ? 'georgi' : 'you');

export interface RummyRules {
    handSize: number;
    /** Knocking is allowed with at most this much deadwood. */
    knockLimit: number;
    ginBonus: number;
    undercutBonus: number;
    /** The game ends at this. */
    target: number;
    /** The hand is a draw when the stock is down to this. */
    stockFloor: number;
    dealDelay: number;
    botDelay: number;
    resultDelay: number;
}

export const DEFAULT_RULES: RummyRules = { handSize: 10, knockLimit: 10, ginBonus: 25, undercutBonus: 25, target: 100, stockFloor: 2, dealDelay: 500, botDelay: 900, resultDelay: 800 };

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
/** A 1 … K 13 (the ace is low). */
export const rankIndex = (c: CardData) => RANKS.indexOf(c.rank) + 1;
export const same = (a: CardData, b: CardData) => a.rank === b.rank && a.suit === b.suit;
export const code = (c: CardData) => `${c.rank}${c.suit}`;

/** A card's deadwood: A 1, 2 – 10 by number, J / Q / K 10. */
export function cardValue(c: CardData): number {
    return Math.min(10, rankIndex(c));
}

export const fullDeck = () => deckCards('full');

export type MeldKind = 'set' | 'run';
export interface Meld {
    kind: MeldKind;
    cards: CardData[];
}

/** Every meld in a hand (sets of 3 and 4, every run of 3 or more), possibly overlapping. */
export function allMelds(hand: readonly CardData[]): Meld[] {
    const melds: Meld[] = [];
    for (const rank of RANKS) {
        const cards = hand.filter((c) => c.rank === rank);
        if (cards.length >= 3) {
            melds.push({ kind: 'set', cards });
            if (cards.length === 4) for (let skip = 0; skip < 4; skip++) melds.push({ kind: 'set', cards: cards.filter((_, i) => i !== skip) });
        }
    }
    for (const suit of ['S', 'H', 'D', 'C']) {
        const cards = hand.filter((c) => c.suit === suit).sort((a, b) => rankIndex(a) - rankIndex(b));
        for (let i = 0; i < cards.length; i++) {
            let j = i;
            while (j + 1 < cards.length && rankIndex(cards[j + 1]) === rankIndex(cards[j]) + 1) {
                j++;
                if (j - i >= 2) melds.push({ kind: 'run', cards: cards.slice(i, j + 1) });
            }
        }
    }
    return melds;
}

export interface Arrangement {
    melds: Meld[];
    deadwood: CardData[];
    points: number;
}

/** The melds that leave the least deadwood (searched over every combination of melds that do not share a card). */
export function arrange(hand: readonly CardData[]): Arrangement {
    const melds = allMelds(hand);
    let best: Arrangement = { melds: [], deadwood: [...hand], points: hand.reduce((s, c) => s + cardValue(c), 0) };
    const search = (from: number, used: Set<string>, chosen: Meld[]) => {
        const deadwood = hand.filter((c) => !used.has(code(c)));
        const points = deadwood.reduce((s, c) => s + cardValue(c), 0);
        if (points < best.points) best = { melds: [...chosen], deadwood, points };
        for (let i = from; i < melds.length; i++) {
            const m = melds[i];
            if (m.cards.some((c) => used.has(code(c)))) continue;
            const next = new Set(used);
            for (const c of m.cards) next.add(code(c));
            search(i + 1, next, [...chosen, m]);
        }
    };
    search(0, new Set(), []);
    return best;
}

export const deadwood = (hand: readonly CardData[]) => arrange(hand).points;

/** The best card to throw from 11: the one that leaves the least deadwood (on a tie, the higher card); never `keep`. */
export function bestDiscard(hand: readonly CardData[], keep: CardData | null = null): { card: CardData; points: number } {
    let best: { card: CardData; points: number } | null = null;
    for (const card of hand) {
        if (keep && same(card, keep)) continue;
        const points = deadwood(hand.filter((c) => !same(c, card)));
        if (!best || points < best.points || (points === best.points && cardValue(card) > cardValue(best.card))) best = { card, points };
    }
    return best!;
}

/** Cards of the defender's deadwood that fit the knocker's melds (a run's end, a set's fourth), laid off one by one. */
export function layOff(melds: readonly Meld[], cards: readonly CardData[]): { laid: CardData[]; left: CardData[] } {
    const grown = melds.map((m) => ({ kind: m.kind, cards: [...m.cards] }));
    let left = [...cards];
    const laid: CardData[] = [];
    for (let changed = true; changed; ) {
        changed = false;
        for (const card of left) {
            const fits = grown.find((m) => {
                if (m.kind === 'set') return m.cards.length < 4 && m.cards[0].rank === card.rank;
                if (m.cards[0].suit !== card.suit) return false;
                const ranks = m.cards.map(rankIndex);
                return rankIndex(card) === Math.min(...ranks) - 1 || rankIndex(card) === Math.max(...ranks) + 1;
            });
            if (fits) {
                fits.cards.push(card);
                laid.push(card);
                left = left.filter((c) => !same(c, card));
                changed = true;
                break;
            }
        }
    }
    return { laid, left };
}

export interface HandResult {
    knocker: Seat;
    gin: boolean;
    undercut: boolean;
    /** Who scores and how much. */
    winner: Seat;
    points: number;
    knockerMelds: Meld[];
    knockerDeadwood: number;
    defenderMelds: Meld[];
    /** The defender's deadwood after laying off. */
    defenderDeadwood: number;
    laidOff: CardData[];
}

/**
 * A knock settled: gin (no deadwood) scores 25 + the defender's deadwood, no laying off; otherwise the defender
 * lays off and the lower deadwood wins the difference – the defender with an undercut bonus of 25 if it is not
 * higher than the knocker's.
 */
export function settleKnock(knocker: Seat, knockerHand: readonly CardData[], defenderHand: readonly CardData[], rules: RummyRules): HandResult {
    const k = arrange(knockerHand);
    const d = arrange(defenderHand);
    const gin = k.points === 0;
    const { laid, left } = gin ? { laid: [], left: d.deadwood } : layOff(k.melds, d.deadwood);
    const defenderDeadwood = left.reduce((s, c) => s + cardValue(c), 0);
    const base = { knocker, gin, knockerMelds: k.melds, knockerDeadwood: k.points, defenderMelds: d.melds, defenderDeadwood, laidOff: laid };
    if (gin) return { ...base, undercut: false, winner: knocker, points: rules.ginBonus + defenderDeadwood };
    if (defenderDeadwood <= k.points) return { ...base, undercut: true, winner: other(knocker), points: rules.undercutBonus + k.points - defenderDeadwood };
    return { ...base, undercut: false, winner: knocker, points: defenderDeadwood - k.points };
}

/** Hand order: the melds first (each in order), then the deadwood by suit and rank. */
export function sortForShow(hand: readonly CardData[]): CardData[] {
    const { melds, deadwood: dw } = arrange(hand);
    const bySuitRank = (a: CardData, b: CardData) => 'SHCD'.indexOf(a.suit) - 'SHCD'.indexOf(b.suit) || rankIndex(a) - rankIndex(b);
    return [...melds.flatMap((m) => [...m.cards].sort(m.kind === 'run' ? (a, b) => rankIndex(a) - rankIndex(b) : bySuitRank)), ...[...dw].sort(bySuitRank)];
}
