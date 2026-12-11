import { deckCards, type CardData } from '../../components';

/**
 * Pure „Канаста“ rules – one clear version for two (you against Георги): two decks without jokers (104 cards,
 * the twos are wild), 15 cards each, two cards drawn a turn. No state, no timing.
 *
 * - Melds: three or more of a rank (4 … A), at least two natural cards, never more wild cards than natural ones
 *   and at most three. Seven or more cards make a canasta: natural (no wild card) 500, mixed 300.
 * - Red threes go down by themselves (100 each) and are replaced; black threes stop the discard pile.
 * - The first meld of a hand must be worth at least 50 (90 from 1500 points, 15 below 0).
 * - The discard pile is taken with two natural cards of its top card's rank (they make a meld with it).
 * - Going out needs a canasta (+100). Cards: 2 and A 20, K – 8 10, 7 – 4 5, black 3 5; laid cards count for,
 *   cards left in the hand against.
 */

export type Seat = 'you' | 'georgi';
export const SEATS: readonly Seat[] = ['you', 'georgi'];
export const other = (seat: Seat): Seat => (seat === 'you' ? 'georgi' : 'you');
export type Rank = CardData['rank'];

export interface CanastaRules {
    handSize: number;
    target: number;
    canastaNatural: number;
    canastaMixed: number;
    redThree: number;
    goingOut: number;
    dealDelay: number;
    botDelay: number;
    resultDelay: number;
}

export const DEFAULT_RULES: CanastaRules = { handSize: 15, target: 2500, canastaNatural: 500, canastaMixed: 300, redThree: 100, goingOut: 100, dealDelay: 600, botDelay: 900, resultDelay: 900 };

export interface CCard {
    /** Unique among the 104 („1:7H“ = the second deck's 7♥). */
    id: string;
    rank: Rank;
    suit: CardData['suit'];
}

export interface Meld {
    rank: Rank;
    cards: CCard[];
}

export const isWild = (c: CCard) => c.rank === '2';
export const isRedThree = (c: CCard) => c.rank === '3' && (c.suit === 'H' || c.suit === 'D');
export const isBlackThree = (c: CCard) => c.rank === '3' && (c.suit === 'S' || c.suit === 'C');
/** Ranks that can make a meld (threes cannot). */
export const MELD_RANKS: readonly Rank[] = ['4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

/** A card's points: 2 and A 20, K – 8 10, 7 – 4 5, a black 3 5 (a red 3 is a bonus of its own). */
export function cardValue(c: CCard): number {
    if (c.rank === '2' || c.rank === 'A') return 20;
    if (['K', 'Q', 'J', '10', '9', '8'].includes(c.rank)) return 10;
    if (isRedThree(c)) return 0;
    return 5;
}

export const sumValue = (cards: readonly CCard[]) => cards.reduce((s, c) => s + cardValue(c), 0);

/** The 104 cards of two decks. */
export function twoDecks(): CCard[] {
    return [0, 1].flatMap((d) => deckCards('full').map((c) => ({ id: `${d}:${c.rank}${c.suit}`, rank: c.rank, suit: c.suit })));
}

/** The rank a group of cards would meld as (its natural cards' one rank), or null. */
export function meldRank(cards: readonly CCard[]): Rank | null {
    const naturals = cards.filter((c) => !isWild(c));
    if (!naturals.length) return null;
    const rank = naturals[0].rank;
    return naturals.every((c) => c.rank === rank) && MELD_RANKS.includes(rank) ? rank : null;
}

/** Is this a valid meld: 3+ cards of one rank, 2+ natural, wild ≤ natural and ≤ 3? */
export function validMeld(cards: readonly CCard[]): boolean {
    const rank = meldRank(cards);
    if (!rank || cards.length < 3) return false;
    const wild = cards.filter(isWild).length;
    const natural = cards.length - wild;
    return natural >= 2 && wild <= natural && wild <= 3;
}

export const isCanasta = (m: Meld) => m.cards.length >= 7;
export const isNatural = (m: Meld) => !m.cards.some(isWild);

/** The minimum first meld of a hand for a score. */
export function minimumMeld(score: number): number {
    if (score < 0) return 15;
    if (score < 1500) return 50;
    return 90;
}

export interface Table {
    hands: Record<Seat, CCard[]>;
    /** Face down; the last card is on top. */
    stock: CCard[];
    /** Face up; the last card is on top. */
    pile: CCard[];
    melds: Record<Seat, Meld[]>;
    redThrees: Record<Seat, CCard[]>;
    /** Whether a seat has made its first meld this hand. */
    opened: Record<Seat, boolean>;
    turn: Seat;
    step: 'draw' | 'play';
    /** Who went out (null = nobody yet); `ended` also when the stock ran out. */
    out: Seat | null;
    ended: boolean;
}

/** Red threes in a hand go down and are replaced from the stock (again while more come). */
function layRedThrees(t: Table, seat: Seat): void {
    for (let guard = 0; guard < 20; guard++) {
        const red = t.hands[seat].filter(isRedThree);
        if (!red.length) return;
        t.hands[seat] = t.hands[seat].filter((c) => !isRedThree(c));
        t.redThrees[seat] = [...t.redThrees[seat], ...red];
        for (let i = 0; i < red.length && t.stock.length; i++) t.hands[seat].push(t.stock.pop()!);
    }
}

/** A shuffled deal: 15 each (red threes down and replaced), one card up starts the pile (a red three or a two is buried). */
export function deal(deck: readonly CCard[], handSize: number, first: Seat): Table {
    const cards = [...deck];
    const t: Table = {
        hands: { you: [], georgi: [] },
        stock: cards,
        pile: [],
        melds: { you: [], georgi: [] },
        redThrees: { you: [], georgi: [] },
        opened: { you: false, georgi: false },
        turn: first,
        step: 'draw',
        out: null,
        ended: false,
    };
    for (let i = 0; i < handSize; i++) for (const seat of SEATS) t.hands[seat].push(t.stock.pop()!);
    for (const seat of SEATS) layRedThrees(t, seat);
    let up = t.stock.pop()!;
    while ((isWild(up) || isRedThree(up)) && t.stock.length) {
        t.stock.unshift(up);
        up = t.stock.pop()!;
    }
    t.pile = [up];
    return t;
}

function copy(t: Table): Table {
    return {
        ...t,
        hands: { you: [...t.hands.you], georgi: [...t.hands.georgi] },
        stock: [...t.stock],
        pile: [...t.pile],
        melds: { you: t.melds.you.map((m) => ({ ...m, cards: [...m.cards] })), georgi: t.melds.georgi.map((m) => ({ ...m, cards: [...m.cards] })) },
        redThrees: { you: [...t.redThrees.you], georgi: [...t.redThrees.georgi] },
        opened: { ...t.opened },
    };
}

const pick = (hand: readonly CCard[], ids: readonly string[]) => ids.map((id) => hand.find((c) => c.id === id)).filter((c): c is CCard => !!c);
const without = (hand: readonly CCard[], ids: readonly string[]) => hand.filter((c) => !ids.includes(c.id));
export const hasCanasta = (t: Table, seat: Seat) => t.melds[seat].some(isCanasta);

/** Two cards from the stock (red threes go down and are replaced); an empty stock ends the hand. */
export function drawStock(t: Table): Table {
    const next = copy(t);
    if (!next.stock.length) {
        next.ended = true;
        return next;
    }
    for (let i = 0; i < 2 && next.stock.length; i++) next.hands[t.turn].push(next.stock.pop()!);
    layRedThrees(next, t.turn);
    next.step = 'play';
    return next;
}

/** The two natural cards of the hand that take the pile with its top card (null = the pile cannot be taken). */
export function pileTakers(t: Table, seat: Seat, minimum: number): CCard[] | null {
    const top = t.pile[t.pile.length - 1];
    if (!top || isWild(top) || isBlackThree(top) || !MELD_RANKS.includes(top.rank)) return null;
    const naturals = t.hands[seat].filter((c) => c.rank === top.rank);
    if (naturals.length < 2) return null;
    const pair = naturals.slice(0, 2);
    if (!t.opened[seat] && !t.melds[seat].some((m) => m.rank === top.rank) && sumValue([top, ...pair]) < minimum) return null;
    return pair;
}

/** Takes the whole pile: its top and two natural cards make (or join) a meld, the rest goes into the hand. */
export function takePile(t: Table, minimum: number): Table | null {
    const seat = t.turn;
    const pair = pileTakers(t, seat, minimum);
    if (!pair || t.step !== 'draw') return null;
    const next = copy(t);
    const top = next.pile.pop()!;
    next.hands[seat] = [...without(next.hands[seat], pair.map((c) => c.id)), ...next.pile];
    next.pile = [];
    const meld = next.melds[seat].find((m) => m.rank === top.rank);
    if (meld) meld.cards.push(top, ...pair);
    else next.melds[seat].push({ rank: top.rank, cards: [top, ...pair] });
    next.opened[seat] = true;
    next.step = 'play';
    layRedThrees(next, seat);
    return next;
}

/** Without a canasta a seat cannot go out, so melding must leave it two cards (one to throw, one to keep). */
function leavesOk(t: Table, seat: Seat, left: number): boolean {
    return left >= 2 || hasCanasta(t, seat);
}

/** Lays a new meld of these cards (no meld of that rank yet; the first meld of the hand at least the minimum). */
export function newMeld(t: Table, ids: readonly string[], minimum: number): Table | null {
    const seat = t.turn;
    if (t.step !== 'play') return null;
    const cards = pick(t.hands[seat], ids);
    if (cards.length !== ids.length || !validMeld(cards)) return null;
    const rank = meldRank(cards)!;
    if (t.melds[seat].some((m) => m.rank === rank)) return null;
    if (!t.opened[seat] && sumValue(cards) < minimum) return null;
    const next = copy(t);
    next.hands[seat] = without(next.hands[seat], ids);
    next.melds[seat].push({ rank, cards });
    next.opened[seat] = true;
    if (!leavesOk(next, seat, next.hands[seat].length)) return null;
    if (!next.hands[seat].length) next.out = seat;
    return next;
}

/** Adds cards to the seat's meld of `rank` (after its first meld). */
export function addToMeld(t: Table, rank: Rank, ids: readonly string[]): Table | null {
    const seat = t.turn;
    if (t.step !== 'play' || !t.opened[seat]) return null;
    const meld = t.melds[seat].find((m) => m.rank === rank);
    const cards = pick(t.hands[seat], ids);
    if (!meld || !cards.length || cards.length !== ids.length || !validMeld([...meld.cards, ...cards])) return null;
    const next = copy(t);
    next.hands[seat] = without(next.hands[seat], ids);
    next.melds[seat].find((m) => m.rank === rank)!.cards.push(...cards);
    if (!leavesOk(next, seat, next.hands[seat].length)) return null;
    if (!next.hands[seat].length) next.out = seat;
    return next;
}

/** Throws a card and ends the turn; the last card thrown goes out (only with a canasta). */
export function discard(t: Table, id: string): Table | null {
    const seat = t.turn;
    const card = t.hands[seat].find((c) => c.id === id);
    if (t.step !== 'play' || !card) return null;
    const next = copy(t);
    next.hands[seat] = without(next.hands[seat], [id]);
    next.pile.push(card);
    if (!next.hands[seat].length) {
        if (!hasCanasta(next, seat)) return null;
        next.out = seat;
        return next;
    }
    next.turn = other(seat);
    next.step = 'draw';
    return next;
}

export interface SeatScore {
    melds: number;
    canastas: number;
    redThrees: number;
    goingOut: number;
    inHand: number;
    total: number;
}

/** A seat's points for the hand: laid cards, canastas, red threes (against when it laid nothing), going out, minus the hand. */
export function scoreSeat(t: Table, seat: Seat, rules: CanastaRules): SeatScore {
    const melds = t.melds[seat].reduce((s, m) => s + sumValue(m.cards), 0);
    const canastas = t.melds[seat].filter(isCanasta).reduce((s, m) => s + (isNatural(m) ? rules.canastaNatural : rules.canastaMixed), 0);
    const red = t.redThrees[seat].length * rules.redThree;
    const redThrees = t.melds[seat].length ? red : -red;
    const goingOut = t.out === seat ? rules.goingOut : 0;
    const inHand = sumValue(t.hands[seat]);
    return { melds, canastas, redThrees, goingOut, inHand, total: melds + canastas + redThrees + goingOut - inHand };
}

/** Hand order: wild cards last, the rest by rank then suit. */
const ORDER: Rank[] = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
export function sortHand(cards: readonly CCard[]): CCard[] {
    return [...cards].sort((a, b) => ORDER.indexOf(a.rank) - ORDER.indexOf(b.rank) || a.suit.localeCompare(b.suit) || a.id.localeCompare(b.id));
}
